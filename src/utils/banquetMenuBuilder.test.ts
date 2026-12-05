import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeRateBillingType,
  isHallRentalBillingMode,
  loadMasterMenuPreset,
  addMenuCategory,
  renameMenuCategory,
  deleteMenuCategory,
  addDishItem,
  updateDishItemName,
  toggleDishItemDietary,
  moveDishItem,
  deleteDishItem,
  countBanquetMenuDishes,
  lockMenuSpecForFP,
  flattenMenuSpecToStrings,
  MASTER_BANQUET_MENU_PRESETS,
} from './banquetMenuBuilder';
import { DEFAULT_MENU_COURSES_MASTER } from '../data/initialData';

test('normalizeRateBillingType maps exact labels and legacy labels accurately', () => {
  assert.equal(normalizeRateBillingType('Hall Rental'), 'Hall Rental');
  assert.equal(normalizeRateBillingType('F&B Fullstack'), 'F&B Fullstack');
  assert.equal(normalizeRateBillingType('Hall Rent only'), 'Hall Rental');
  assert.equal(normalizeRateBillingType('Venue with Meal'), 'F&B Fullstack');
  assert.equal(isHallRentalBillingMode('Hall Rental'), true);
  assert.equal(isHallRentalBillingMode('F&B Fullstack'), false);
});

test('loadMasterMenuPreset loads Silver, Gold, and Platinum Banquet Packages with zero prices', () => {
  for (const preset of MASTER_BANQUET_MENU_PRESETS) {
    const loaded = loadMasterMenuPreset(preset.id);
    assert.ok(loaded, `Preset ${preset.name} must load`);
    assert.equal(loaded.presetName, preset.name);
    assert.ok(loaded.categories.length >= 5, 'Should include 5 standard courses');
    const counts = countBanquetMenuDishes(loaded);
    assert.ok(counts.totalDishes > 8);
    // Verify no dish item contains any price field or ₹ symbol
    for (const cat of loaded.categories) {
      for (const item of cat.items) {
        assert.ok(!('price' in item));
        assert.ok(!item.name.includes('₹'));
      }
    }
  }
});

test('Course category and dish CRUD: add, rename, toggle Veg/Non-Veg, reorder, delete', () => {
  let spec = addMenuCategory({ categories: [] }, 'Welcome Beverages');
  assert.equal(spec.categories.length, 1);
  const catId = spec.categories[0].id;

  spec = renameMenuCategory(spec, catId, 'Signature Welcome Drinks');
  assert.equal(spec.categories[0].categoryName, 'Signature Welcome Drinks');

  spec = addDishItem(spec, catId, 'Tender Coconut Cooler', 'Veg');
  spec = addDishItem(spec, catId, 'Chicken Shorba', 'Veg');
  assert.equal(spec.categories[0].items.length, 2);

  const secondId = spec.categories[0].items[1].id;
  spec = toggleDishItemDietary(spec, catId, secondId);
  assert.equal(spec.categories[0].items[1].dietary, 'Non-Veg');

  // Reorder second item up to index 0
  spec = moveDishItem(spec, catId, secondId, 'up');
  assert.equal(spec.categories[0].items[0].name, 'Chicken Shorba');
  assert.equal(spec.categories[0].items[1].name, 'Tender Coconut Cooler');

  // Update dish name
  spec = updateDishItemName(spec, catId, secondId, 'Chettinad Chicken Shorba');
  assert.equal(spec.categories[0].items[0].name, 'Chettinad Chicken Shorba');

  // Delete item
  const firstId = spec.categories[0].items[1].id;
  spec = deleteDishItem(spec, catId, firstId);
  assert.equal(spec.categories[0].items.length, 1);

  // Delete category
  spec = deleteMenuCategory(spec, catId);
  assert.equal(spec.categories.length, 0);
});

test('lockMenuSpecForFP snapshots clean courses, tags, and hard-locks for Published FP Section 4A & 4B', () => {
  const loaded = loadMasterMenuPreset('preset-gold-banquet')!;
  const locked = lockMenuSpecForFP(loaded, '2026-11-19T10:30:00.000Z');
  assert.ok(locked);
  assert.equal(locked.lockedAtPublish, true);
  assert.equal(locked.publishedSnapshotAt, '2026-11-19T10:30:00.000Z');

  const flattened = flattenMenuSpecToStrings(locked);
  assert.ok(flattened.some(line => line.includes('[Veg]')));
  assert.ok(flattened.some(line => line.includes('[Non-Veg]')));
  assert.ok(flattened.some(line => line.startsWith('Starters:')));
});

test('DEFAULT_MENU_COURSES_MASTER provides prefixed active courses and price-free Veg/Non-Veg dishes', () => {
  assert.ok(DEFAULT_MENU_COURSES_MASTER.length >= 7);
  for (const course of DEFAULT_MENU_COURSES_MASTER) {
    assert.equal(course.isActive, true);
    assert.ok(course.name.trim().length > 0);
    assert.ok(course.dishes.length > 0, `Course ${course.name} should have standard dishes`);
    for (const dish of course.dishes) {
      assert.ok(dish.dietary === 'Veg' || dish.dietary === 'Non-Veg');
      assert.ok(!('price' in dish));
      assert.ok(!dish.name.includes('₹'));
    }
  }
});
