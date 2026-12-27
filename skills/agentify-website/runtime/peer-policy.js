// Only a URL explicitly entered in the runtime link prompt may extend a prompt-mode peer policy.
export function visitorEnteredPeerAllowed(target, manifest, visitorEntered = false) {
  if (!visitorEntered || manifest?.peer_policy?.mode !== "prompt") return false;
  try {
    const url = new URL(String(target || ""));
    return ["https:","http:"].includes(url.protocol) &&
      !url.username && !url.password &&
      url.origin === String(target);
  } catch {
    return false;
  }
}
