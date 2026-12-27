import test from "node:test";
import assert from "node:assert/strict";
import { visitorEnteredPeerAllowed } from "../skills/agentify-website/runtime/peer-policy.js";

test("prompt policy allows only an exact HTTP(S) origin entered by the visitor", () => {
  const manifest = {peer_policy:{mode:"prompt"}};
  assert.equal(visitorEnteredPeerAllowed("https://agents.example",manifest,true),true);
  assert.equal(visitorEnteredPeerAllowed("http://localhost:8080",manifest,true),false);
  assert.equal(visitorEnteredPeerAllowed("https://agents.example",manifest,false),false);
  assert.equal(visitorEnteredPeerAllowed("https://agents.example",{peer_policy:{mode:"closed"}},true),false);
  assert.equal(visitorEnteredPeerAllowed("javascript:alert(1)",manifest,true),false);
  assert.equal(visitorEnteredPeerAllowed("https://user:pass@agents.example",manifest,true),false);
  assert.equal(visitorEnteredPeerAllowed("https://agents.example/path",manifest,true),false);
});
