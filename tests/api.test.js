const request = require('supertest');
const { createApp } = require('../src/app');

describe('API integration', () => {
  test('full flow: create sale, advance payout, reconcile, check balance, withdraw', async () => {
    const app = createApp();

    const createRes = await request(app)
      .post('/api/sales')
      .send({ userId: 'api_user', brand: 'brand_1', earning: 40 });
    expect(createRes.status).toBe(201);
    const saleId = createRes.body.id;

    const advanceRes = await request(app).post('/api/users/api_user/advance-payout/run');
    expect(advanceRes.status).toBe(200);
    expect(advanceRes.body.results[0].amount).toBe(4);

    const reconcileRes = await request(app)
      .post(`/api/sales/${saleId}/reconcile`)
      .send({ status: 'approved' });
    expect(reconcileRes.status).toBe(200);
    expect(reconcileRes.body.adjustmentAmount).toBe(36);

    const balanceRes = await request(app).get('/api/users/api_user/balance');
    expect(balanceRes.body.availableBalance).toBe(40);

    const withdrawRes = await request(app)
      .post('/api/users/api_user/withdrawals')
      .send({ amount: 40 });
    expect(withdrawRes.status).toBe(201);

    const balanceAfterHold = await request(app).get('/api/users/api_user/balance');
    expect(balanceAfterHold.body.availableBalance).toBe(0);
  });

  test('rejecting a sale claws back the advance', async () => {
    const app = createApp();

    const createRes = await request(app)
      .post('/api/sales')
      .send({ userId: 'api_user_2', brand: 'brand_2', earning: 50 });
    const saleId = createRes.body.id;

    await request(app).post('/api/users/api_user_2/advance-payout/run');

    const reconcileRes = await request(app)
      .post(`/api/sales/${saleId}/reconcile`)
      .send({ status: 'rejected' });
    expect(reconcileRes.body.adjustmentAmount).toBe(-5);

    const balanceRes = await request(app).get('/api/users/api_user_2/balance');
    expect(balanceRes.body.availableBalance).toBe(0);
  });
});
