import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const workflow = readFileSync(new URL("../.github/workflows/deploy-mcp-gateway.yml", import.meta.url), "utf8");

test("manual gateway deployment validates exact confirmation in a visible job", () => {
  assert.match(workflow, /deploy:\n    runs-on:/);
  assert.doesNotMatch(workflow, /deploy:\n\s+if:/);
  assert.match(workflow, /CONFIRM_DEPLOY: \$\{\{ inputs\.confirm_deploy \}\}/);
  assert.match(workflow, /\[\[ "\$CONFIRM_DEPLOY" != "DEPLOY" \]\]/);
  assert.match(workflow, /No deployment was attempted/);
});
