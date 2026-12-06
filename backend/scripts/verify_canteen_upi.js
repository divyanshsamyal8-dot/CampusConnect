import assert from 'node:assert/strict';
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
import {
  getMyNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from '../controllers/notificationController.js';
import { requireAdmin } from '../middleware/authMiddleware.js';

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

  try {
    // 1. Lookup real student & admin profiles in live Supabase DB
    const profilesRes = await pool.query(
      'SELECT id, full_name, roll_number, role FROM public.profiles ORDER BY created_at ASC LIMIT 20'
    );
    const adminProfile = profilesRes.rows.find((p) => p.role === 'admin');
    const students = profilesRes.rows.filter((p) => p.role !== 'admin');
    assert(adminProfile, 'Expected at least 1 admin profile in public.profiles');
    assert(students.length >= 2, 'Expected at least 2 non-admin student profiles in public.profiles');

    const studentA = students[0];
    const studentB = students[1];

    // 2. Verify menu lookup
    const menuRes = mockRes();
    await getMenu({ query: {} }, menuRes);
    assert.equal(menuRes.statusCode, 200);
    assert(menuRes.body.data.length >= 2);
    const item1 = menuRes.body.data[0];
    const item2 = menuRes.body.data[1];
    const expectedTotal = Number((Number(item1.price) * 2 + Number(item2.price) * 1).toFixed(2));

    // 3. Student A places order (tampered client prices/status ignored)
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
    assert.equal(orderRes.statusCode, 201);
    const createdOrder = orderRes.body.data;
    createdOrderIds.push(createdOrder.id);

    assert.equal(createdOrder.status, 'pending_payment');
    assert.equal(createdOrder.paymentStatus, 'pending');
    assert.equal(createdOrder.totalAmount, expectedTotal);
    assert(createdOrder.payment.upiUri.includes(`pa=${process.env.CANTEEN_UPI_ID}`));
    assert(createdOrder.payment.upiUri.includes(`pn=${encodeURIComponent(process.env.CANTEEN_UPI_NAME)}`));
    assert(createdOrder.payment.upiUri.includes(`am=${expectedTotal.toFixed(2)}&cu=INR&tn=${createdOrder.orderCode}`));

    // Appears in Admin Awaiting Payment bucket
    const awaitingPayRes = mockRes();
    await getAdminOrders({ query: { status: 'pending_payment' } }, awaitingPayRes);
    assert.equal(awaitingPayRes.statusCode, 200);
    assert(awaitingPayRes.body.data.some((o) => o.id === createdOrder.id));

    // Idempotent retry returns same order without duplicate
    const retryRes = mockRes();
    await placeOrder(orderReq, retryRes);
    assert.equal(retryRes.statusCode, 200);
    assert.equal(retryRes.body.idempotent, true);
    assert.equal(retryRes.body.data.id, createdOrder.id);

    // 4. Non-owner student B cannot read or confirm-submit student A's order
    const unauthViewRes = mockRes();
    await getMyOrderById({ params: { id: createdOrder.id }, user: { id: studentB.id } }, unauthViewRes);
    assert.equal(unauthViewRes.statusCode, 403);

    const unauthPaySubmitRes = mockRes();
    await submitPaymentConfirmation({ params: { id: createdOrder.id }, user: { id: studentB.id } }, unauthPaySubmitRes);
    assert.equal(unauthPaySubmitRes.statusCode, 403);

    // 5. Student A clicks "I've Completed Payment" -> Awaiting Verification only
    const submitPayRes = mockRes();
    await submitPaymentConfirmation({ params: { id: createdOrder.id }, user: { id: studentA.id } }, submitPayRes);
    assert.equal(submitPayRes.statusCode, 200);
    assert.equal(submitPayRes.body.data.status, 'payment_verification_pending');
    assert.equal(submitPayRes.body.data.paymentStatus, 'verification_pending');

    // Repeat submission blocked
    const repeatSubmitRes = mockRes();
    await submitPaymentConfirmation({ params: { id: createdOrder.id }, user: { id: studentA.id } }, repeatSubmitRes);
    assert.equal(repeatSubmitRes.statusCode, 409);

    // 6. Normal student blocked from admin order confirmation/rejection
    const blockStudentAdminRes = mockRes();
    const allowed = await runMiddleware(
      requireAdmin,
      { profile: { role: studentA.role || 'student' } },
      blockStudentAdminRes
    );
    assert.equal(allowed, false);
    assert.equal(blockStudentAdminRes.statusCode, 403);

    // 7. Order appears in Admin Portal under Awaiting Verification
    const adminOrdersRes = mockRes();
    await getAdminOrders({ query: { status: 'payment_verification_pending' } }, adminOrdersRes);
    assert.equal(adminOrdersRes.statusCode, 200);
    assert(adminOrdersRes.body.data.some((o) => o.id === createdOrder.id));
    assert(adminOrdersRes.body.summary.awaiting_verification >= 1);

    // 8. Admin confirms payment (no email config required!) -> moves to confirmed & notifies student persistently
    const confirmRes = mockRes();
    await confirmOrderPayment({ params: { id: createdOrder.id }, user: { id: adminProfile.id } }, confirmRes);
    assert.equal(confirmRes.statusCode, 200);
    assert.equal(confirmRes.body.data.status, 'confirmed');
    assert.equal(confirmRes.body.data.paymentStatus, 'verified');
    assert.equal(confirmRes.body.data.paymentVerifiedBy, adminProfile.id);
    assert(confirmRes.body.notification, 'Persistent verification notification should be created');

    // Duplicate confirm returns 409 and emits NO duplicate notification
    const dupConfirmRes = mockRes();
    await confirmOrderPayment({ params: { id: createdOrder.id }, user: { id: adminProfile.id } }, dupConfirmRes);
    assert.equal(dupConfirmRes.statusCode, 409);

    // Order appears in Confirmed / Preparing bucket
    const confPrepRes = mockRes();
    await getAdminOrders({ query: { status: 'confirmed_preparing' } }, confPrepRes);
    assert.equal(confPrepRes.statusCode, 200);
    assert(confPrepRes.body.data.some((o) => o.id === createdOrder.id && o.status === 'confirmed'));

    // 9. Kitchen workflow progression -> ready -> completed + persistent notifications
    for (const nextStatus of ['preparing', 'ready', 'completed']) {
      const stageRes = mockRes();
      await updateOrderStatus(
        { params: { id: createdOrder.id }, body: { status: nextStatus }, user: { id: adminProfile.id } },
        stageRes
      );
      assert.equal(stageRes.statusCode, 200);
      assert.equal(stageRes.body.data.status, nextStatus);
    }

    // 10. Verify Student A persistent notifications & security isolation
    const notifsResA = mockRes();
    await getMyNotifications({ user: { id: studentA.id } }, notifsResA);
    assert.equal(notifsResA.statusCode, 200);
    const verifiedNotifs = notifsResA.body.data.filter(
      (n) => n.orderId === createdOrder.id && n.type === 'canteen_payment_verified'
    );
    assert.equal(verifiedNotifs.length, 1, 'Expected exactly 1 verification notification');
    assert(verifiedNotifs[0].message.includes(createdOrder.orderCode));
    assert(verifiedNotifs[0].message.includes(expectedTotal.toFixed(2)));
    assert.equal(verifiedNotifs[0].isRead, false);

    // Student B cannot see or mark Student A's notification read
    const notifsResB = mockRes();
    await getMyNotifications({ user: { id: studentB.id } }, notifsResB);
    assert(!notifsResB.body.data.some((n) => n.orderId === createdOrder.id));

    const forbidMarkRes = mockRes();
    await markNotificationAsRead({ params: { id: verifiedNotifs[0].id }, user: { id: studentB.id } }, forbidMarkRes);
    assert.equal(forbidMarkRes.statusCode, 403);

    // Student A marks notification read
    const markReadRes = mockRes();
    await markNotificationAsRead({ params: { id: verifiedNotifs[0].id }, user: { id: studentA.id } }, markReadRes);
    assert.equal(markReadRes.statusCode, 200);
    assert.equal(markReadRes.body.data.isRead, true);

    // Mark all read works cleanly
    const markAllRes = mockRes();
    await markAllNotificationsAsRead({ user: { id: studentA.id } }, markAllRes);
    assert.equal(markAllRes.statusCode, 200);

    // Verify DB RLS policy prevents direct INSERT on notifications from authenticated users
    const notifPols = await pool.query(
      "SELECT cmd FROM pg_policies WHERE schemaname='public' AND tablename='notifications'"
    );
    assert(!notifPols.rows.some((r) => r.cmd === 'INSERT' || r.cmd === 'ALL'), 'Students must not have INSERT policy on notifications');

    // Student My Orders shows updated status
    const myOrdersRes = mockRes();
    await getMyOrders({ user: { id: studentA.id } }, myOrdersRes);
    assert(myOrdersRes.body.data.some((o) => o.id === createdOrder.id && o.status === 'completed'));

    // 11. Rejection test with required reason + persistent notification + duplicate rejection guard
    const order2Res = mockRes();
    await placeOrder(
      { user: { id: studentA.id }, headers: {}, body: { items: [{ menuItemId: item1.id, quantity: 1 }] } },
      order2Res
    );
    const order2 = order2Res.body.data;
    createdOrderIds.push(order2.id);

    await submitPaymentConfirmation({ params: { id: order2.id }, user: { id: studentA.id } }, mockRes());

    // Blank reason rejected with 400
    const blankRejectRes = mockRes();
    await rejectOrderPayment(
      { params: { id: order2.id }, body: { reason: '   ' }, user: { id: adminProfile.id } },
      blankRejectRes
    );
    assert.equal(blankRejectRes.statusCode, 400);

    // Valid rejection reason
    const rejectReasonText = 'Amount not received in canteen UPI app';
    const rejectRes = mockRes();
    await rejectOrderPayment(
      { params: { id: order2.id }, body: { reason: rejectReasonText }, user: { id: adminProfile.id } },
      rejectRes
    );
    assert.equal(rejectRes.statusCode, 200);
    assert.equal(rejectRes.body.data.status, 'rejected');
    assert.equal(rejectRes.body.data.paymentStatus, 'rejected');
    assert.equal(rejectRes.body.data.rejectionReason, rejectReasonText);
    assert(rejectRes.body.notification.message.includes(order2.orderCode));
    assert(rejectRes.body.notification.message.includes(rejectReasonText));

    // Duplicate rejection blocked
    const dupRejectRes = mockRes();
    await rejectOrderPayment(
      { params: { id: order2.id }, body: { reason: rejectReasonText }, user: { id: adminProfile.id } },
      dupRejectRes
    );
    assert.equal(dupRejectRes.statusCode, 409);

    // Order appears in Admin Rejected filter bucket
    const rejectedBucketRes = mockRes();
    await getAdminOrders({ query: { status: 'rejected' } }, rejectedBucketRes);
    assert(rejectedBucketRes.body.data.some((o) => o.id === order2.id));

    // 12. Student cancels unpaid pending_payment order
    const order3Res = mockRes();
    await placeOrder(
      { user: { id: studentB.id }, headers: {}, body: { items: [{ menuItemId: item2.id, quantity: 1 }] } },
      order3Res
    );
    const order3 = order3Res.body.data;
    createdOrderIds.push(order3.id);

    const cancelRes = mockRes();
    await cancelMyOrder({ params: { id: order3.id }, user: { id: studentB.id } }, cancelRes);
    assert.equal(cancelRes.statusCode, 200);
    assert.equal(cancelRes.body.data.status, 'cancelled');

    const ovRes = mockRes();
    await getAdminOverview({ profile: adminProfile }, ovRes);
    assert.equal(ovRes.statusCode, 200);

    console.log('ALL ADMIN VERIFICATION, NOTIFICATION & SECURITY TESTS PASSED!');
  } finally {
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
