import assert from "node:assert/strict";
import test from "node:test";
import { API_KEY_PROVIDERS, providerForApiKey } from "../../../../skills/agentify-website/runtime/ui.js";

test("DeepSeek and Kimi presets use their documented OpenAI-compatible endpoints", () => {
  const deepseek = API_KEY_PROVIDERS.find((provider) => provider.name === "DeepSeek");
  const kimi = API_KEY_PROVIDERS.find((provider) => provider.name === "Kimi (Moonshot)");

  assert.deepEqual(
    { router: deepseek.router, model: deepseek.model, keyUrl: deepseek.keyUrl },
    {
      router: "https://api.deepseek.com",
      model: "deepseek-flash",
      keyUrl: "https://platform.deepseek.com/api_keys",
    },
  );
  assert.deepEqual(
    { router: kimi.router, model: kimi.model, keyUrl: kimi.keyUrl },
    {
      router: "https://api.moonshot.ai/v1",
      model: "kimi-k3.1-pro",
      keyUrl: "https://platform.kimi.ai/docs/get-your-api-key",
    },
  );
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
