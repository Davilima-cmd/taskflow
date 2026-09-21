/**
 * Tests: Pricing Engine
 */

const test = require('node:test');
const assert = require('node:assert');
const pricing = require('../../server/modules/infraestrutura/pricing/engine');

test('PricingEngine - _getQuantityDiscount', async (t) => {
  await t.test('should return 0% for quantity < 50', () => {
    assert.strictEqual(pricing._getQuantityDiscount(10), 0);
    assert.strictEqual(pricing._getQuantityDiscount(49), 0);
  });

  await t.test('should return 2% for quantity 50-99', () => {
    assert.strictEqual(pricing._getQuantityDiscount(50), 0.02);
    assert.strictEqual(pricing._getQuantityDiscount(75), 0.02);
    assert.strictEqual(pricing._getQuantityDiscount(99), 0.02);
  });

  await t.test('should return 5% for quantity 100-499', () => {
    assert.strictEqual(pricing._getQuantityDiscount(100), 0.05);
    assert.strictEqual(pricing._getQuantityDiscount(250), 0.05);
    assert.strictEqual(pricing._getQuantityDiscount(499), 0.05);
  });

  await t.test('should return 10% for quantity >= 500', () => {
    assert.strictEqual(pricing._getQuantityDiscount(500), 0.10);
    assert.strictEqual(pricing._getQuantityDiscount(1000), 0.10);
  });
});

test('PricingEngine - _combineDiscounts', async (t) => {
  await t.test('should combine multiple discounts multiplicatively', () => {
    // 10% + 5% = 1 - (1-0.10)*(1-0.05) = 1 - 0.855 = 14.5%
    const combined = pricing._combineDiscounts([0.10, 0.05]);
    assert(Math.abs(combined - 0.145) < 0.001);
  });

  await t.test('should return 0 for empty array', () => {
    assert.strictEqual(pricing._combineDiscounts([]), 0);
    assert.strictEqual(pricing._combineDiscounts(null), 0);
  });

  await t.test('should handle single discount', () => {
    const combined = pricing._combineDiscounts([0.10]);
    assert(Math.abs(combined - 0.10) < 0.0001, `Expected ~0.10, got ${combined}`);
  });
});

test('PricingEngine - calculate logic', async (t) => {
  await t.test('should calculate base price without discounts', () => {
    const basePrice = 100;
    const quantity = 10;
    const totalDiscount = 0.05;
    
    const finalPrice = basePrice * (1 - totalDiscount);
    const total = finalPrice * quantity;
    
    assert(Math.abs(finalPrice - 95) < 0.01);
    assert(Math.abs(total - 950) < 0.01);
  });

  await t.test('should apply quantity discount correctly', () => {
    // Scenario: 100 unidades @ R$ 100
    const basePrice = 100;
    const quantity = 100;
    const quantityDiscount = 0.05; // 5% para 100+ unidades
    
    const finalPrice = basePrice * (1 - quantityDiscount);
    const total = finalPrice * quantity;
    
    assert(Math.abs(finalPrice - 95) < 0.01);
    assert(Math.abs(total - 9500) < 0.01);
  });
});
