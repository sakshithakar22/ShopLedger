'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const inventory = require('../lib/inventory');
const orders = require('../lib/orders');

function product(stock, reserved) {
  return { id: 1, sku: 'SKU-1', name: 'Rice', hsn: '1006', price: 100, stock, reserved };
}

test('inventory.check allows qty equal to sellable stock, rejects more, and allows zero', () => {
  const products = [product(1, 0)];

  const exactlyOne = inventory.check(products, [{ id: 1, qty: 1 }]);
  const twoUnits = inventory.check(products, [{ id: 1, qty: 2 }]);
  const zeroUnits = inventory.check(products, [{ id: 1, qty: 0 }]);

  assert.deepEqual(exactlyOne, { ok: true });
  assert.equal(twoUnits.ok, false);
  assert.deepEqual(zeroUnits, { ok: true });
});

test('inventory.check counts stock minus reserved and allows the last sellable unit', () => {
  const products = [product(4, 3)];

  assert.deepEqual(inventory.check(products, [{ id: 1, qty: 1 }]), { ok: true });
  assert.equal(inventory.check(products, [{ id: 1, qty: 2 }]).ok, false);
});

test('inventory.release lowers reserved units for productId reservation items', () => {
  const products = [product(4, 3)];

  inventory.release(products, [{ productId: 1, qty: 2 }]);

  assert.equal(products[0].stock, 4);
  assert.equal(products[0].reserved, 1);
});

test('cancelling a pending route-shaped order restores stock exactly once', () => {
  const item = { id: 1, sku: 'SKU-1', name: 'Rice', hsn: '1006', price: 100, qty: 2 };
  const db = {
    products: [product(7, 3)],
    orders: [{ id: 1001, status: 'pending', paymentMode: 'cash', items: [item], total: 200 }]
  };
  const before = { stock: db.products[0].stock, reserved: db.products[0].reserved };

  inventory.reserve(db.products, db.orders[0].items);
  const afterReserve = { stock: db.products[0].stock, reserved: db.products[0].reserved };

  const cancelled = orders.cancel(db, 1001, 'Test cancellation');
  const afterCancel = { stock: db.products[0].stock, reserved: db.products[0].reserved };
  const secondCancel = orders.cancel(db, 1001, 'Second cancellation');

  assert.deepEqual(before, { stock: 7, reserved: 3 });
  assert.deepEqual(afterReserve, { stock: 5, reserved: 3 });
  assert.equal(cancelled.ok, true);
  assert.equal(cancelled.order.status, 'cancelled');
  assert.deepEqual(afterCancel, before);
  assert.equal(secondCancel.ok, false);
  assert.deepEqual({ stock: db.products[0].stock, reserved: db.products[0].reserved }, before);
});

test('REGRESSION: inventory.check allows exactly the sellable quantity but never more', () => {
  const products = [product(1, 0)];

  assert.deepEqual(inventory.check(products, [{ id: 1, qty: 1 }]), { ok: true });
  assert.equal(inventory.check(products, [{ id: 1, qty: 2 }]).ok, false);

  const reservedProduct = [product(4, 3)];
  assert.deepEqual(inventory.check(reservedProduct, [{ id: 1, qty: 1 }]), { ok: true });
  assert.equal(inventory.check(reservedProduct, [{ id: 1, qty: 2 }]).ok, false);
});

test('REGRESSION: cancelling a route-shaped pending order restores stock exactly once', () => {
  const item = { id: 1, sku: 'SKU-1', name: 'Rice', hsn: '1006', price: 100, qty: 2 };
  const db = {
    products: [product(7, 3)],
    orders: [{ id: 1001, status: 'pending', paymentMode: 'cash', items: [item], total: 200 }]
  };
  const before = { stock: db.products[0].stock, reserved: db.products[0].reserved };

  inventory.reserve(db.products, db.orders[0].items);
  const afterReserve = { stock: db.products[0].stock, reserved: db.products[0].reserved };
  const cancelled = orders.cancel(db, 1001, 'Test cancellation');
  const afterCancel = { stock: db.products[0].stock, reserved: db.products[0].reserved };
  const secondCancel = orders.cancel(db, 1001, 'Second cancellation');

  assert.deepEqual(before, { stock: 7, reserved: 3 });
  assert.deepEqual(afterReserve, { stock: 5, reserved: 3 });
  assert.equal(cancelled.ok, true);
  assert.deepEqual(afterCancel, before);
  assert.equal(secondCancel.ok, false);
  assert.deepEqual({ stock: db.products[0].stock, reserved: db.products[0].reserved }, before);
});
