import test from "node:test";
import assert from "node:assert/strict";
import {registerActions} from "../site-actions.js";

function validateRuntimeSchema(schema,path) {
  assert.ok(schema && typeof schema==="object",path+" must have a schema");
  if (schema.type==="object") {
    assert.ok(schema.properties && typeof schema.properties==="object" && !Array.isArray(schema.properties),path+" object schemas require properties");
    assert.notEqual(schema.additionalProperties,true,path+" must reject additional properties");
    for (const [key,value] of Object.entries(schema.properties)) validateRuntimeSchema(value,path+"."+key);
  } else if (schema.type==="array") {
    validateRuntimeSchema(schema.items,path+"[]");
  }
}

test("every registered AI Space action uses schemas supported by the production runtime",()=>{
  const actions=[];
  registerActions({register:action=>actions.push(action)});
  assert.ok(actions.length>=20);
  for (const action of actions) validateRuntimeSchema(action.inputSchema,action.name);
  const byName = new Map(actions.map(action => [action.name, action]));
  assert.equal(byName.get("list_missions")?.effect, "read");
  assert.equal(byName.get("create_mission")?.effect, "write");
  assert.equal(byName.get("update_mission_status")?.effect, "write");
  assert.equal(byName.get("add_mission_step")?.effect, "write");
  assert.equal(byName.get("update_mission_step")?.effect, "write");
  assert.deepEqual(byName.get("update_mission_status")?.inputSchema.properties.status.enum, ["active","paused","done"]);
  assert.equal(byName.get("list_mission_runs")?.effect, "read");
  assert.equal(byName.get("create_mission_run")?.effect, "write");
  assert.equal(byName.get("update_mission_run_step")?.effect, "write");
  assert.equal(byName.get("update_mission_run_status")?.effect, "write");
  assert.equal(byName.get("inspect_agent_site")?.effect, "irreversible");
  assert.deepEqual(byName.get("update_mission_run_step")?.inputSchema.properties.status.enum, ["running","blocked","failed","completed"]);
});
