import assert from "node:assert/strict";
import test from "node:test";
import { API_KEY_PROVIDERS, providerButtons, providerForApiKey } from "../../../../skills/agentify-website/runtime/ui.js";

test("new provider presets are visible as selectable settings buttons", () => {
  const names = providerButtons().map((provider) => provider.name);
  assert.ok(names.includes("DeepSeek"));
  assert.ok(names.includes("Kimi (Moonshot)"));
  assert.ok(names.includes("Grok via OpenRouter"));
});

test("DeepSeek and Kimi presets use their documented OpenAI-compatible endpoints", () => {
  const deepseek = API_KEY_PROVIDERS.find((provider) => provider.name === "DeepSeek");
  const kimi = API_KEY_PROVIDERS.find((provider) => provider.name === "Kimi (Moonshot)");

  assert.deepEqual(
    { router: deepseek.router, model: deepseek.model, keyUrl: deepseek.keyUrl, accessNote: deepseek.accessNote },
    {
      router: "https://api.deepseek.com",
      model: "deepseek-flash",
      keyUrl: "https://platform.deepseek.com/api_keys",
      accessNote: "API key; usage billed",
    },
  );
  assert.deepEqual(
    { router: kimi.router, model: kimi.model, keyUrl: kimi.keyUrl, accessNote: kimi.accessNote },
    {
      router: "https://api.moonshot.ai/v1",
      model: "kimi-k3.1-pro",
      keyUrl: "https://platform.kimi.ai/docs/get-your-api-key",
      accessNote: "API key; top-up required for K3.1 Pro",
    },
  );
});

test("Grok is offered through OpenRouter without pretending its native API is Chat Completions", () => {
  const grok = API_KEY_PROVIDERS.find((provider) => provider.name === "Grok via OpenRouter");
  assert.equal(grok.router, "https://openrouter.ai/api/v1");
  assert.equal(grok.model, "x-ai/grok-4.7");
  assert.deepEqual(grok.keyPrefixes, []);
  assert.equal(grok.keyUrl, "https://openrouter.ai/settings/keys");
  assert.equal(grok.accessNote, "OpenRouter key; paid usage");
});

test("ambiguous sk- keys are not guessed to be DeepSeek or Kimi", () => {
  assert.equal(providerForApiKey("sk-example-provider-key"), null);
  assert.equal(providerForApiKey("sk-or-example"), API_KEY_PROVIDERS.find((p) => p.name === "OpenRouter"));
  assert.equal(providerForApiKey("sk-ant-example"), API_KEY_PROVIDERS.find((p) => p.name === "Anthropic"));
});

test("existing uniquely identifiable provider prefixes remain recognized", () => {
  assert.equal(providerForApiKey("AIza-example"), API_KEY_PROVIDERS.find((p) => p.name === "Google AI Studio"));
  assert.equal(providerForApiKey("gsk_example"), API_KEY_PROVIDERS.find((p) => p.name === "Groq"));
  assert.equal(providerForApiKey("otk_v1_eu_example"), API_KEY_PROVIDERS.find((p) => p.name === "Otari EU"));
});
