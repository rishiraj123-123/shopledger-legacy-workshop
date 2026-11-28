'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const pricing = require('../lib/pricing');
const invoice = require('../lib/invoice');

// These fixtures are deliberately in-memory. Do not import lib/store or read db.json.

test('invoice figures match the totals charged by order pricing', () => {
  const items = [{ id: 1, name: 'Rice', sku: 'RICE-1', hsn: '1006', price: 640, qty: 1 }];
  const billed = pricing.computeTotals(items, '');
  const printed = invoice.computeInvoiceFigures({ items, coupon: '' });

  assert.deepEqual(
    { subtotal: printed.subtotal, discount: printed.discount, tax: printed.tax, cgst: printed.cgst, sgst: printed.sgst, total: printed.total },
    { subtotal: billed.subtotal, discount: billed.discount, tax: billed.tax, cgst: billed.cgst, sgst: billed.sgst, total: billed.total }
  );
});

test('invoice uses the HSN GST rate used by order pricing', () => {
  const items = [{ id: 1, name: 'Rice', sku: 'RICE-1', hsn: '1006', price: 1000, qty: 1 }];
  const billed = pricing.computeTotals(items, '');
  const printed = invoice.computeInvoiceFigures({ items, coupon: '' });

  assert.equal(billed.tax, 50);
  assert.equal(billed.total, 1050);
  assert.equal(printed.rows[0].gstPercent, 5);
  assert.equal(printed.tax, billed.tax);
  assert.equal(printed.total, billed.total);
});

test('invoice coupon and GST breakdown match order pricing', () => {
  const items = [{ id: 2, name: 'Tea', sku: 'TEA-1', hsn: '0902', price: 1000, qty: 1 }];
  const billed = pricing.computeTotals(items, 'SAVE10');
  const printed = invoice.computeInvoiceFigures({ items, coupon: 'SAVE10' });

  assert.equal(billed.discount, 100);
  assert.equal(billed.tax, 162);
  assert.equal(billed.total, 1062);
  assert.equal(printed.discount, billed.discount);
  assert.equal(printed.tax, billed.tax);
  assert.equal(printed.total, billed.total);
});

test('invoice uses the configured maximum coupon discount used by order pricing', () => {
  const items = [{ id: 3, name: 'Tea', sku: 'TEA-2', hsn: '0902', price: 2000, qty: 1 }];
  const billed = pricing.computeTotals(items, 'SAVE10');
  const printed = invoice.computeInvoiceFigures({ items, coupon: 'SAVE10' });

  assert.equal(billed.discount, 150); // SAVE10 is capped at 150 for order pricing.
  assert.equal(printed.discount, billed.discount);
  assert.equal(billed.tax, 333);
  assert.equal(printed.tax, billed.tax);
  assert.equal(billed.total, 2183);
  assert.equal(printed.total, billed.total);
});

test('invoice interprets fractional gstRate the same way as order pricing', () => {
  const item = { id: 4, name: 'Test item', hsn: '1006', price: 100, qty: 1, gstRate: 0.05 };

  assert.equal(pricing.computeTotals([item], '').tax, 5);
  assert.equal(invoice.computeInvoiceFigures({ items: [item], coupon: '' }).tax, 5);
});

test('rendered invoice GST and total match the order ledger', () => {
  const items = [{ id: 5, name: 'Rice', sku: 'RICE-2', hsn: '1006', price: 1000, qty: 1 }];
  const billed = pricing.computeTotals(items, '');
  const printed = invoice.computeInvoiceFigures({ items, coupon: '' });
  const html = invoice.render({ id: 42, items, coupon: '', total: billed.total });

  assert.equal(billed.cgst, 25);
  assert.equal(billed.sgst, 25);
  assert.equal(printed.cgst, 25);
  assert.equal(printed.sgst, 25);
  assert.match(html, /CGST \+ SGST \(Total GST\)/);
  assert.doesNotMatch(html, /CGST<|SGST</);
  assert.match(html, /Invoice Total<\/td><td class="r">[^<]*1050\.00/);
  assert.doesNotMatch(html, /Accountant Reconciliation Notice/);
});
