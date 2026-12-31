import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import {join} from "node:path";

test("GitHub workflows use Node 24-compatible action majors",()=>{
  const directory=new URL("../.github/workflows/",import.meta.url);
  const files=readdirSync(directory).filter(name=>name.endsWith(".yml"));
  const source=files.map(name=>readFileSync(new URL(name,directory),"utf8")).join("\n");
  assert.doesNotMatch(source,/actions\/checkout@v4/);
  assert.doesNotMatch(source,/actions\/setup-node@v4/);
  assert.doesNotMatch(source,/actions\/upload-artifact@v4/);
  assert.doesNotMatch(source,/actions\/cache@v4/);
  assert.doesNotMatch(source,/actions\/setup-java@v4/);
  assert.doesNotMatch(source,/gradle\/actions\/setup-gradle@v4/);
  assert.doesNotMatch(source,/android-actions\/setup-android@v3/);
  assert.match(source,/actions\/checkout@v6/);
  assert.match(source,/actions\/setup-node@v7/);
  assert.match(source,/actions\/upload-artifact@v6/);
});
