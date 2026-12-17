// Add a row here to offer another provider. `chat` providers can run the Command
// Center. `tool` providers only store a key. `later` is shown and cannot be connected yet.
export const AI_PROVIDERS = [
  { id: "openai", name: "OpenAI", detail: "ChatGPT", kind: "chat", auth: "key", baseURL: "https://api.openai.com/v1", model: "gpt-4o-mini", protocol: "openai" },
  { id: "grok", name: "Grok", detail: "xAI", kind: "chat", auth: "key", baseURL: "https://api.x.ai/v1", model: "grok-3", protocol: "openai" },
  { id: "gemini", name: "Gemini", detail: "Google", kind: "chat", auth: "key", baseURL: "https://generativelanguage.googleapis.com/v1beta/openai", model: "gemini-2.5-flash", protocol: "openai" },
  { id: "claude", name: "Claude", detail: "Anthropic", kind: "chat", auth: "key", baseURL: "https://api.anthropic.com/v1", model: "claude-sonnet-4-5", protocol: "anthropic" },
  { id: "mimo", name: "Mimo", detail: "Xiaomi", kind: "chat", auth: "key", baseURL: "https://api.xiaomimimo.com/v1", model: "mimo-v2.6-pro", protocol: "openai", header: "api-key" },
  { id: "deepseek", name: "DeepSeek", kind: "chat", auth: "key", baseURL: "https://api.deepseek.com", model: "deepseek-chat", protocol: "openai" },
  { id: "kimi", name: "Kimi K2", detail: "Moonshot", kind: "chat", auth: "key", baseURL: "https://api.moonshot.ai/v1", model: "kimi-k2.6", protocol: "openai" },
  { id: "mistral", name: "Mistral", kind: "chat", auth: "key", baseURL: "https://api.mistral.ai/v1", model: "mistral-small-latest", protocol: "openai" },
  { id: "perplexity", name: "Perplexity", kind: "later", auth: "none" },
  { id: "together", name: "Together.ai", kind: "chat", auth: "key", baseURL: "https://api.together.xyz/v1", model: "meta-llama/Meta-Llama-3.1-8B-Instruct-Turbo", protocol: "openai" },
  { id: "elevenlabs", name: "Eleven Labs", detail: "Text to speech", kind: "tool", auth: "key" },
  { id: "ollama", name: "Ollama", detail: "Local model", kind: "chat", auth: "url", baseURL: "http://127.0.0.1:11434", model: "llama3.2", protocol: "openai" },
  { id: "brave", name: "Brave API", kind: "tool", auth: "key" },
  { id: "hume", name: "Hume", detail: "Empathic voice", kind: "tool", auth: "key" },
];

export const providerById = (id) => AI_PROVIDERS.find((item) => item.id === id) ?? null;

export const chatProviders = () => AI_PROVIDERS.filter((item) => item.kind === "chat");
