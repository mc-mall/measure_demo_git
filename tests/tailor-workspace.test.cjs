const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const source = fs.readFileSync(require.resolve("../tailor/workspace.js"), "utf8");
const { sections } = vm.runInNewContext(source + "\nTailorDesk");

test("archive preview uses saved product fields without duplicating flattened measurements", () => {
  const record = {
    product_measurements: [
      {
        product_id: "shirt",
        product_name: "襯衫",
        pattern_name: "修身",
        fields: [
          { field_id: "chest", name: "胸圍", value: 92, mode: "body", type: "number" },
          { field_id: "sleeve", name: "袖長", value: "", mode: "adjustment", type: "number" },
        ],
      },
    ],
    measurements: { "shirt.chest": 92 },
  };
  const original = structuredClone(record);
  const groups = sections(record, {});
  assert.equal(groups.length, 1);
  assert.equal(groups[0].pattern, "修身");
  assert.equal(groups[0].fields.length, 2);
  assert.equal(groups[0].fields[0].mode, "body");
  assert.equal(groups[0].fields[1].value, "");
  assert.deepEqual(record, original);
});

test("legacy fields appear once, retaining zero adjustments and custom labels", () => {
  const record = { measurements: { shoulder: 0, extra: "平肩" }, measurement_labels: { extra: "特體" } };
  const groups = sections(record, {
    suit: [
      ["shoulder", "肩寬", "signed_number", "male"],
      ["shoulder", "肩寬", "signed_number", "female"],
      ["size", "尺碼", "select"],
    ],
  });
  assert.equal(groups.length, 2);
  assert.equal(groups[0].fields.length, 1);
  assert.equal(groups[0].fields[0].value, 0);
  assert.equal(groups[0].fields[0].cm, true);
  assert.equal(groups[1].fields[0].name, "特體");
  assert.equal(groups[1].fields[0].value, "平肩");
  assert.equal(sections({}, {}).length, 0);
});
