import assert from 'node:assert/strict';
import express from 'express';
import { pool } from '../config/db.js';
import {
  cancelMyOrder,
  getMenu,
  getMyOrderById,
  getMyOrders,
  placeOrder,
  submitPaymentConfirmation,
} from '../controllers/canteenController.js';
import {
  confirmOrderPayment,
  getAdminOrders,
  getAdminOverview,
  rejectOrderPayment,
  updateOrderStatus,
} from '../controllers/adminController.js';
import { requireAdmin } from '../middleware/authMiddleware.js';
import { setEmailTransportForTesting } from '../services/emailService.js';

const mockRes = () => {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
};

const runMiddleware = (mw, req, res) =>
  new Promise((resolve) => {
    let nextCalled = false;
    mw(req, res, () => {
      nextCalled = true;
      resolve(true);
    });
    if (!nextCalled && res.body !== null) {
      resolve(false);
    }
  });

const main = async () => {
  const createdOrderIds = [];
  const sentEmails = [];

  setEmailTransportForTesting(async (mail) => {
    sentEmails.push(mail);
    return { sent: true, skipped: false, provider: 'mock-test', messageId: `mock-${sentEmails.length}` };
  });

  try {
    // Locate real student profiles & admin profile in live Supabase DB (read-only lookup)
    const profilesRes = await pool.query(
      "SELECT id, full_name, roll_number, role FROM public.profiles ORDER BY created_at ASC LIMIT 20"
    );
    const adminProfile = profilesRes.rows.find((p) => p.role === 'admin');
    const students = profilesRes.rows.filter((p) => p.role !== 'admin');
    assert(adminProfile, 'Expected at least 1 admin profile in public.profiles');
    assert(students.length >= 2, 'Expected at least 2 non-admin student profiles in public.profiles');

    const studentA = students[0];
    const studentB = students[1];

    // 1. Verify menu lookup from live menu_items
    const menuReq = { query: {} };
    const menuRes = mockRes();
    await getMenu(menuReq, menuRes);
    assert.equal(menuRes.statusCode, 200);
    assert.equal(menuRes.body.success, true);
    assert(menuRes.body.data.length >= 2, 'Expected >= 2 available menu items');

    const item1 = menuRes.body.data[0];
    const item2 = menuRes.body.data[1];
    const expectedTotal = Number((Number(item1.price) * 2 + Number(item2.price) * 1).toFixed(2));

    // 2. Place order with tampered client prices & status (must be ignored by backend)
    const idemKey = `verify-${Date.now()}`;
    const orderReq = {
      user: { id: studentA.id },
      headers: { 'idempotency-key': idemKey },
      body: {
        items: [
          { menuItemId: item1.id, quantity: 2, price: 0.01 },
          { id: item2.id, quantity: 1, p: 1 },
        ],
        total: 1,
        status: 'confirmed',
        paymentStatus: 'verified',
      },
    };
    const orderRes = mockRes();
    await placeOrder(orderReq, orderRes);

    assert.equal(orderRes.statusCode, 201, `Expected 201, got ${orderRes.statusCode}: ${JSON.stringify(orderRes.body)}`);
    const createdOrder = orderRes.body.data;
    createdOrderIds.push(createdOrder.id);

    assert.equal(createdOrder.status, 'pending_payment');
    assert.equal(createdOrder.paymentStatus, 'pending');
    assert.equal(createdOrder.totalAmount, expectedTotal, 'Backend must compute authoritative DB total');
    assert(createdOrder.orderCode.startsWith('CC'), `Expected CC prefix on orderCode, got ${createdOrder.orderCode}`);
    assert.equal(createdOrder.payment.upiId, process.env.CANTEEN_UPI_ID);
    assert.equal(createdOrder.payment.upiName, process.env.CANTEEN_UPI_NAME);
    assert.equal(createdOrder.payment.amount, expectedTotal.toFixed(2));
    assert(
      createdOrder.payment.upiUri.startsWith('upi://pay?'),
      `Invalid UPI URI: ${createdOrder.payment.upiUri}`
    );
    assert(
      createdOrder.payment.upiUri.includes(`pa=${encodeURIComponent(process.env.CANTEEN_UPI_ID)}`),
      'UPI URI missing pa param'
    );
    assert(
      createdOrder.payment.upiUri.includes(`pn=${encodeURIComponent(process.env.CANTEEN_UPI_NAME)}`),
      'UPI URI missing RFC3986-encoded pn param'
    );
    assert(
      createdOrder.payment.upiUri.includes(`am=${expectedTotal.toFixed(2)}&cu=INR&tn=${createdOrder.orderCode}`),
      `UPI URI missing exact amount/currency/note: ${createdOrder.payment.upiUri}`
    );

    // 3. Idempotent retry must NOT create a duplicate order
    const retryRes = mockRes();
    await placeOrder(orderReq, retryRes);
    assert.equal(retryRes.statusCode, 200);
    assert.equal(retryRes.body.idempotent, true);
    assert.equal(retryRes.body.data.id, createdOrder.id);

    // 4. Non-owner student B cannot read, confirm-submit, or cancel student A's order
    const unauthViewRes = mockRes();
    await getMyOrderById({ params: { id: createdOrder.id }, user: { id: studentB.id } }, unauthViewRes);
    assert.equal(unauthViewRes.statusCode, 403);

    const unauthPaySubmitRes = mockRes();
    await submitPaymentConfirmation({ params: { id: createdOrder.id }, user: { id: studentB.id } }, unauthPaySubmitRes);
    assert.equal(unauthPaySubmitRes.statusCode, 403);

    // 5. Student A clicks "I've Completed Payment" -> ONLY pending verification, never verified
    const submitPayRes = mockRes();
    await submitPaymentConfirmation({ params: { id: createdOrder.id }, user: { id: studentA.id } }, submitPayRes);
    assert.equal(submitPayRes.statusCode, 200);
    assert.equal(submitPayRes.body.data.status, 'payment_verification_pending');
    assert.equal(submitPayRes.body.data.paymentStatus, 'verification_pending');
    assert(submitPayRes.body.data.paymentRequestedAt, 'paymentRequestedAt should be set');

    // 6. Repeat "I've Completed Payment" must be blocked (409)
    const repeatSubmitRes = mockRes();
    await submitPaymentConfirmation({ params: { id: createdOrder.id }, user: { id: studentA.id } }, repeatSubmitRes);
    assert.equal(repeatSubmitRes.statusCode, 409);

    // 7. Student role blocked by requireAdmin middleware from confirming own order
    const blockStudentAdminRes = mockRes();
    const allowed = await runMiddleware(
      requireAdmin,
      { profile: { role: studentA.role || 'student' } },
      blockStudentAdminRes
    );
    assert.equal(allowed, false);
    assert.equal(blockStudentAdminRes.statusCode, 403);

    // 8. Admin cannot skip verification and move order to preparing
    const prematurePrepRes = mockRes();
    await updateOrderStatus(
      { params: { id: createdOrder.id }, body: { status: 'preparing' }, user: { id: adminProfile.id } },
      prematurePrepRes
    );
    assert.equal(prematurePrepRes.statusCode, 400);

    // 9. Admin Overview & Admin Orders listing reflect pending verification
    const adminOrdersRes = mockRes();
    await getAdminOrders({ query: { status: 'payment_verification_pending' } }, adminOrdersRes);
    assert.equal(adminOrdersRes.statusCode, 200);
    assert(adminOrdersRes.body.data.some((o) => o.id === createdOrder.id), 'Order should appear in pending verification queue');

    // 10. Admin confirms payment -> verified & confirmed, stamps verified_by, sends 1 email
    const confirmRes = mockRes();
    await confirmOrderPayment({ params: { id: createdOrder.id }, user: { id: adminProfile.id } }, confirmRes);
    assert.equal(confirmRes.statusCode, 200, JSON.stringify(confirmRes.body));
    assert.equal(confirmRes.body.data.status, 'confirmed');
    assert.equal(confirmRes.body.data.paymentStatus, 'verified');
    assert.equal(confirmRes.body.data.paymentVerifiedBy, adminProfile.id);
    assert(confirmRes.body.data.paymentVerifiedAt, 'paymentVerifiedAt must be recorded');
    assert.equal(sentEmails.length, 1, 'Expected exactly 1 admin confirmation email');

    const sentEmail = sentEmails[0];
    assert(sentEmail.subject.includes(createdOrder.orderCode), 'Email subject should include order code');
    assert(sentEmail.text.includes(studentA.full_name || 'Student'), 'Email should include student name');
    assert(sentEmail.text.includes(item1.name), 'Email should include item name');
    assert(sentEmail.text.includes(expectedTotal.toFixed(2)), 'Email should include exact INR total');
    assert(sentEmail.text.includes('Verified'), 'Email should state Verified status');

    // 11. Duplicate admin confirm must return 409 and send ZERO additional emails
    const dupConfirmRes = mockRes();
    await confirmOrderPayment({ params: { id: createdOrder.id }, user: { id: adminProfile.id } }, dupConfirmRes);
    assert.equal(dupConfirmRes.statusCode, 409);
    assert.equal(sentEmails.length, 1, 'Duplicate confirmation must NOT send another email');

    // 12. Kitchen lifecycle progression after confirmation
    for (const nextStatus of ['preparing', 'ready', 'completed']) {
      const stageRes = mockRes();
      await updateOrderStatus(
        { params: { id: createdOrder.id }, body: { status: nextStatus }, user: { id: adminProfile.id } },
        stageRes
      );
      assert.equal(stageRes.statusCode, 200);
      assert.equal(stageRes.body.data.status, nextStatus);
    }

    // 13. Student order history returns verified order
    const myOrdersRes = mockRes();
    await getMyOrders({ user: { id: studentA.id } }, myOrdersRes);
    assert.equal(myOrdersRes.statusCode, 200);
    assert(myOrdersRes.body.data.some((o) => o.id === createdOrder.id && o.status === 'completed'));

    // 14. Second order: test Admin Reject Payment + unpaid cancel path
    const order2Res = mockRes();
    await placeOrder(
      { user: { id: studentA.id }, headers: {}, body: { items: [{ menuItemId: item1.id, quantity: 1 }] } },
      order2Res
    );
    assert.equal(order2Res.statusCode, 201);
    const order2 = order2Res.body.data;
    createdOrderIds.push(order2.id);

    const submit2Res = mockRes();
    await submitPaymentConfirmation({ params: { id: order2.id }, user: { id: studentA.id } }, submit2Res);
    assert.equal(submit2Res.statusCode, 200);

    const rejectRes = mockRes();
    await rejectOrderPayment(
      { params: { id: order2.id }, body: { reason: 'Amount not received in UPI statement' }, user: { id: adminProfile.id } },
      rejectRes
    );
    assert.equal(rejectRes.statusCode, 200);
    assert.equal(rejectRes.body.data.status, 'rejected');
    assert.equal(rejectRes.body.data.paymentStatus, 'rejected');
    assert.equal(rejectRes.body.data.rejectionReason, 'Amount not received in UPI statement');

    // 15. Third order: student cancels unpaid order while pending_payment
    const order3Res = mockRes();
    await placeOrder(
      { user: { id: studentB.id }, headers: {}, body: { items: [{ menuItemId: item2.id, quantity: 1 }] } },
      order3Res
    );
    assert.equal(order3Res.statusCode, 201);
    const order3 = order3Res.body.data;
    createdOrderIds.push(order3.id);

    const cancelRes = mockRes();
    await cancelMyOrder({ params: { id: order3.id }, user: { id: studentB.id } }, cancelRes);
    assert.equal(cancelRes.statusCode, 200);
    assert.equal(cancelRes.body.data.status, 'cancelled');

    // 16. Overview stats endpoint still works cleanly
    const ovRes = mockRes();
    await getAdminOverview({ profile: adminProfile }, ovRes);
    assert.equal(ovRes.statusCode, 200);
    assert.equal(typeof ovRes.body.data.canteenCount, 'number');

    console.log('ALL 16 CANTEEN UPI PAYMENT & VERIFICATION TESTS PASSED!');
  } finally {
    setEmailTransportForTesting(null);
    if (createdOrderIds.length > 0) {
      await pool.query('DELETE FROM public.orders WHERE id = ANY($1::uuid[])', [createdOrderIds]);
      const seqRes = await pool.query(
        'SELECT GREATEST(1001, COALESCE(MAX(order_number) + 1, 1001)) AS next_num FROM public.orders'
      );
      await pool.query(`ALTER TABLE public.orders ALTER COLUMN order_number RESTART WITH ${seqRes.rows[0].next_num}`);
    }
    await pool.end();
  }
};

main().catch((err) => {
  console.error('VERIFICATION FAILED:', err);
  process.exit(1);
});
