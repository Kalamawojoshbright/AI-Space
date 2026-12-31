import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const network = JSON.parse(readFileSync(new URL("../ai_space.hocon", import.meta.url), "utf8"));
const specialists = {
  ai_space_builder: "builder",
  ai_space_architect: "architect",
  ai_space_reviewer: "reviewer",
  ai_space_tester: "tester",
  ai_space_researcher: "researcher"
};

test("every specialist requires an exact room ID and task ID", () => {
  for (const [name, role] of Object.entries(specialists)) {
    const agent = network.tools.find(item => item.name === name);
    assert.ok(agent, `missing specialist ${name}`);
    assert.deepEqual(agent.function.parameters.required, ["roomId", "taskId", "request"]);
    assert.equal(agent.function.parameters.properties.taskId.type, "string");
    assert.match(agent.instructions, /find that exact task ID/);
    assert.match(agent.instructions, /assignedTo role exactly matches/);
    assert.match(agent.instructions, /dependencies are incomplete/);
    assert.match(agent.instructions, /mark that exact task completed/);
    assert.match(agent.instructions, /evidenceStatus unverified/);
    assert.ok(role);
  }
});

test("front agent exposes every specialist and requires exact task handoffs", () => {
  const guide = network.tools.find(item => item.name === "ai_space_guide");
  assert.ok(guide);
  for (const name of Object.keys(specialists)) assert.ok(guide.tools.includes(name), `front agent cannot call ${name}`);
  assert.match(guide.instructions, /exact task IDs/);
  assert.match(guide.instructions, /Read the room after each stage/);
});
