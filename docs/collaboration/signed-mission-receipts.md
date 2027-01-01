# Signed mission receipts (experimental)

AI Space can verify a compact signed receipt from an agent whose public key has already passed the browser-local Agent Key Proof challenge.

## Flow

1. Verify the agent's public key with **External agent key proof**.
2. Ask the agent to return a receipt object and a base64url P-256 ECDSA-SHA256 signature over the exact canonical signing text.
3. Call `verify_signed_mission_receipt` with both values.
4. Inspect the stored receipt checks with `list_signed_mission_receipts`.

The signed receipt fields are: protocol/version, unique receipt ID, self-asserted agent label, verified key fingerprint, mission/task IDs, status, short summary, up to ten HTTPS evidence references, issue/expiry times (maximum five minutes), and a nonce.

Canonical signing text is a JSON array in this exact order:
`[protocol, version, receiptId, agentId, fingerprint, missionId, taskId, status, summary, evidenceRefs, issuedAt, expiresAt, nonce]`.

## Trust boundary

A valid signature means the private key corresponding to the previously verified public key signed those exact receipt fields. It does **not** prove the task was completed, that the summary is true, or that evidence references support the claim. AI Space does not fetch evidence URLs during verification. Agent labels remain self-asserted; this does not authenticate Claude, Gemini, DeepSeek, Kimi, Grok, or any provider. Receipts are stored only in the current browser's local storage and do not grant tool permissions.

Receipt IDs and nonces are single-use in this browser. A failed signature consumes the receipt ID to prevent retry ambiguity; request a newly signed receipt with a fresh ID and nonce.


## Mission history linking

When a receipt is verified through the AI Space assistant, the verifier looks for a local mission-run step whose mission ID and step ID match the signed receipt's `missionId` and `taskId`. If found, it adds a signed-receipt reference to that step in the local mission history. The step and run statuses are not changed: a signed agent claim never automatically marks work completed. The mission-run listing exposes the receipt's signer fingerprint, summary, status, evidence references, signature-valid marker, and explicit unverified-claim status.


## External-agent signing example (Node.js 22)

The external agent must retain the same private P-256 key it used to answer the key-possession challenge. It must never return that private key. Given a receipt object and its private JWK, the agent can sign the canonical payload like this:

```js
import { webcrypto } from "node:crypto";

// privateKeyJwk stays inside the agent's own execution environment.
// Never send it back to AI Space or include it in the response.
const privateKey = await webcrypto.subtle.importKey(
  "jwk",
  privateKeyJwk,
  { name: "ECDSA", namedCurve: "P-256" },
  false,
  ["sign"]
);

const signingText = JSON.stringify([
  receipt.protocol,
  receipt.version,
  receipt.receiptId,
  receipt.agentId,
  receipt.fingerprint,
  receipt.missionId,
  receipt.taskId,
  receipt.status,
  receipt.summary,
  receipt.evidenceRefs,
  receipt.issuedAt,
  receipt.expiresAt,
  receipt.nonce
]);

const bytes = await webcrypto.subtle.sign(
  { name: "ECDSA", hash: "SHA-256" },
  privateKey,
  new TextEncoder().encode(signingText)
);

const response = {
  receipt,
  signature: Buffer.from(bytes).toString("base64url")
};
console.log(JSON.stringify(response));
```

The response JSON can be pasted into **Verify a signed mission receipt** in the AI Space interface. The receipt's `missionId` and `taskId` must match an existing local mission and execution step for automatic history linking. If no matching step exists, the signature can still verify but the UI will report that no history link was made.


## Browser workflow

1. In **External agent key proof**, create a challenge and send it to the external agent. Ask it to generate a P-256 keypair, keep the private key in that same agent session, and return only its public JWK and challenge signature.
2. Verify the public-key response in AI Space. The agent label must match the label used in the proof.
3. In the mission board's execution history, choose **Prepare agent receipt** on the relevant run step. AI Space fills a short-lived receipt draft with the exact mission/task IDs and the proved key fingerprint.
4. Copy the signing request to the same external agent. It must use the same private key from step 1, replace the placeholder summary with a factual report, add any HTTPS evidence references, recompute the canonical signing text if it changes fields, and return only the receipt plus signature.
5. Paste that response into **Verify a signed mission receipt** and choose **Verify and link to mission history**.

The browser will attach a successfully verified receipt to the matching mission step. It will not mark that step complete. A receipt request expires after five minutes; prepare a fresh one if it expires. If the agent loses its private key or starts a new session, repeat Agent Key Proof and then prepare a new receipt.
