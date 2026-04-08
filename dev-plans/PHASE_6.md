# Phase 6: LLM Integration (Week 14-17)

## Goal
Integrate local LLM inference into the game for dynamic dialogue tree generation. Implement platform-specific backends: `llama-cpp-2` with Q8_0 GGUF for Windows/Linux, and MLX via Python sidecar for macOS. Build the dialogue UI and wire it into game events.

---

## Model Details

**LFM2.5-1.2B-Thinking** by Liquid AI
- Architecture: Hybrid (10 LIV convolution blocks + 6 GQA attention blocks)
- Context: 32,768 tokens
- Chain-of-thought: `<think>` tags (stripped before parsing)
- Prompt format: ChatML (`<|im_start|>` / `<|im_end|>`)
- Params: temp 0.05-0.1, top_k 50, top_p 0.1, rep_penalty 1.05

| Platform | Format | Size | Backend |
|----------|--------|------|---------|
| Windows/Linux | Q8_0 GGUF | 1.25 GB | llama-cpp-2 (in-process) |
| macOS | MLX-8bit | ~1.3 GB | Python sidecar (mlx-lm) |

---

## Step-by-Step Implementation

### 6.1 LlmBackend Trait

**`src-tauri/src/llm/backend.rs`**

```rust
use async_trait::async_trait;

#[async_trait]
pub trait LlmBackend: Send + Sync {
    /// Generate text with optional GBNF grammar constraint
    async fn generate(
        &self,
        prompt: &str,
        grammar: Option<&str>,
        max_tokens: u32,
        temperature: f32,
    ) -> Result<String, LlmError>;

    /// Check if model is loaded and ready
    fn is_loaded(&self) -> bool;

    /// Load the model into memory
    async fn load_model(&self, model_path: &Path) -> Result<(), LlmError>;

    /// Unload model to free memory
    async fn unload_model(&self) -> Result<(), LlmError>;

    /// Get backend info (name, gpu status, model loaded)
    fn info(&self) -> BackendInfo;
}

pub fn create_backend() -> Box<dyn LlmBackend> {
    #[cfg(target_os = "macos")]
    return Box::new(MlxSidecarBackend::new());

    #[cfg(not(target_os = "macos"))]
    return Box::new(LlamaCppBackend::new());
}
```

### 6.2 LlamaCpp Backend (Windows/Linux)

**`src-tauri/src/llm/llamacpp.rs`**

```rust
use llama_cpp_2::prelude::*;

pub struct LlamaCppBackend {
    model: Arc<Mutex<Option<LlamaModel>>>,
    gpu_available: bool,
}

impl LlamaCppBackend {
    pub fn new() -> Self {
        let gpu_available = Self::detect_vulkan_gpu();
        Self {
            model: Arc::new(Mutex::new(None)),
            gpu_available,
        }
    }

    fn detect_vulkan_gpu() -> bool {
        // Try to initialize Vulkan, return false on failure
        // This determines if we use GPU or CPU for inference
        todo!()
    }
}

#[async_trait]
impl LlmBackend for LlamaCppBackend {
    async fn generate(
        &self,
        prompt: &str,
        grammar: Option<&str>,
        max_tokens: u32,
        temperature: f32,
    ) -> Result<String, LlmError> {
        let model = self.model.clone();
        let prompt = prompt.to_string();
        let grammar = grammar.map(|g| g.to_string());

        tokio::task::spawn_blocking(move || {
            let model = model.lock().map_err(|_| LlmError::ModelLocked)?;
            let model = model.as_ref().ok_or(LlmError::ModelNotLoaded)?;

            let mut ctx = model.create_context(/* params */)?;

            // Apply GBNF grammar if provided
            if let Some(grammar_str) = &grammar {
                ctx.set_grammar(grammar_str)?;
            }

            // Set sampling params
            ctx.set_temperature(temperature);
            ctx.set_top_k(50);
            ctx.set_top_p(0.1);
            ctx.set_repetition_penalty(1.05);

            // Tokenize and generate
            let tokens = ctx.tokenize(&prompt)?;
            ctx.eval(&tokens)?;

            let mut output = String::new();
            for _ in 0..max_tokens {
                let token = ctx.sample()?;
                if ctx.is_eos(token) { break; }
                output.push_str(&ctx.token_to_str(token)?);
            }

            Ok(output)
        }).await.map_err(|e| LlmError::TaskFailed(e.to_string()))?
    }

    async fn load_model(&self, model_path: &Path) -> Result<(), LlmError> {
        let path = model_path.to_path_buf();
        let gpu = self.gpu_available;
        let model_slot = self.model.clone();

        tokio::task::spawn_blocking(move || {
            let params = LlamaModelParams::default()
                .with_n_gpu_layers(if gpu { 99 } else { 0 });
            let model = LlamaModel::load(&path, &params)?;
            *model_slot.lock().unwrap() = Some(model);
            Ok(())
        }).await.map_err(|e| LlmError::TaskFailed(e.to_string()))?
    }
}
```

**Cargo.toml addition:**
```toml
[target.'cfg(not(target_os = "macos"))'.dependencies]
llama-cpp-2 = { version = "0.1", features = ["vulkan"] }
```

### 6.3 MLX Sidecar Backend (macOS)

**`src-tauri/src/llm/mlx_sidecar.rs`**

```rust
use tokio::process::{Command, Child};
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};

pub struct MlxSidecarBackend {
    process: Arc<Mutex<Option<Child>>>,
    stdin: Arc<Mutex<Option<tokio::process::ChildStdin>>>,
    stdout: Arc<Mutex<Option<BufReader<tokio::process::ChildStdout>>>>,
}

impl MlxSidecarBackend {
    async fn ensure_sidecar_running(&self, model_path: &Path) -> Result<(), LlmError> {
        // Launch Python sidecar if not running
        let child = Command::new("python3")
            .arg(sidecar_script_path())
            .arg("--model")
            .arg(model_path)
            .stdin(std::process::Stdio::piped())
            .stdout(std::process::Stdio::piped())
            .stderr(std::process::Stdio::piped())
            .spawn()?;
        // Store handles...
    }
}

#[async_trait]
impl LlmBackend for MlxSidecarBackend {
    async fn generate(
        &self,
        prompt: &str,
        grammar: Option<&str>,
        max_tokens: u32,
        temperature: f32,
    ) -> Result<String, LlmError> {
        // Send JSON-RPC request to sidecar via stdin
        let request = serde_json::json!({
            "jsonrpc": "2.0",
            "method": "generate",
            "params": {
                "prompt": prompt,
                "max_tokens": max_tokens,
                "temperature": temperature,
                "top_k": 50,
                "top_p": 0.1,
                "repetition_penalty": 1.05,
            },
            "id": 1
        });

        // Write request to stdin
        let mut stdin = self.stdin.lock().await;
        let stdin = stdin.as_mut().ok_or(LlmError::SidecarNotRunning)?;
        stdin.write_all(request.to_string().as_bytes()).await?;
        stdin.write_all(b"\n").await?;
        stdin.flush().await?;

        // Read response from stdout
        let mut stdout = self.stdout.lock().await;
        let stdout = stdout.as_mut().ok_or(LlmError::SidecarNotRunning)?;
        let mut line = String::new();
        stdout.read_line(&mut line).await?;

        let response: serde_json::Value = serde_json::from_str(&line)?;
        Ok(response["result"]["text"].as_str().unwrap_or("").to_string())
    }
}
```

**`sidecar/mlx_inference.py`**

```python
#!/usr/bin/env python3
"""MLX inference sidecar for Football Youth Director (macOS)."""

import sys
import json
from mlx_lm import load, generate

def main():
    model_path = sys.argv[2]  # --model <path>
    model, tokenizer = load(model_path)

    # JSON-RPC loop over stdin/stdout
    for line in sys.stdin:
        try:
            request = json.loads(line.strip())
            params = request["params"]

            prompt = params["prompt"]
            max_tokens = params.get("max_tokens", 512)
            temperature = params.get("temperature", 0.1)
            top_k = params.get("top_k", 50)
            top_p = params.get("top_p", 0.1)

            result = generate(
                model, tokenizer,
                prompt=prompt,
                max_tokens=max_tokens,
                temp=temperature,
                top_k=top_k,
                top_p=top_p,
            )

            response = {
                "jsonrpc": "2.0",
                "result": {"text": result},
                "id": request["id"]
            }
        except Exception as e:
            response = {
                "jsonrpc": "2.0",
                "error": {"code": -1, "message": str(e)},
                "id": request.get("id")
            }

        print(json.dumps(response), flush=True)

if __name__ == "__main__":
    main()
```

**`sidecar/requirements.txt`**
```
mlx-lm>=0.20.0
```

### 6.4 GBNF Grammar for Dialogue

**`src-tauri/src/llm/grammar.rs`**

```rust
pub const DIALOGUE_GRAMMAR: &str = r#"
root        ::= "{" ws "\"npc_line\"" ws ":" ws string "," ws "\"emotion\"" ws ":" ws emotion "," ws "\"choices\"" ws ":" ws "[" ws choice "," ws choice "," ws choice ws "]" ws "}"
choice      ::= "{" ws "\"text\"" ws ":" ws string "," ws "\"tone\"" ws ":" ws tone "," ws "\"outcome\"" ws ":" ws string ws "}"
emotion     ::= "\"neutral\"" | "\"happy\"" | "\"angry\"" | "\"sad\"" | "\"excited\"" | "\"nervous\""
tone        ::= "\"friendly\"" | "\"aggressive\"" | "\"diplomatic\"" | "\"sarcastic\"" | "\"pleading\""
string      ::= "\"" ([^"\\] | "\\" .)* "\""
ws          ::= [ \t\n]*
"#;
```

This grammar **forces** exactly 3 choices with the exact JSON schema. The model cannot produce anything else.

### 6.5 Prompt Templates

**`src-tauri/src/llm/prompt.rs`**

```rust
pub fn build_dialogue_prompt(context: &DialogueContext) -> String {
    format!(
        "<|im_start|>system\n\
        You are a dialogue writer for a football youth academy management game. \
        Generate realistic, emotionally nuanced dialogue for NPC interactions. \
        Respond ONLY with valid JSON. No other text.\n\
        Schema: {{\"npc_line\": string, \"emotion\": \"neutral\"|\"happy\"|\"angry\"|\"sad\"|\"excited\"|\"nervous\", \
        \"choices\": [{{\"text\": string, \"tone\": \"friendly\"|\"aggressive\"|\"diplomatic\"|\"sarcastic\"|\"pleading\", \
        \"outcome\": string}}]}}\n\
        <|im_end|>\n\
        <|im_start|>user\n\
        SCENE: {scene}\n\
        NPC: {npc_name}, {npc_role} (personality: {traits}, mood: {mood})\n\
        RELATIONSHIP: {relationship} (1-10 scale, 10 = best)\n\
        CONTEXT: {context}\n\
        Generate the NPC's opening line and exactly 3 player response choices.\n\
        <|im_end|>\n\
        <|im_start|>assistant\n",
        scene = context.scene_description,
        npc_name = context.npc_name,
        npc_role = context.npc_role,
        traits = context.personality_traits.join(", "),
        mood = context.current_mood,
        relationship = context.relationship_level,
        context = context.recent_events_summary,
    )
}
```

### 6.6 Dialogue Generation Pipeline

**`src-tauri/src/llm/dialogue.rs`**

```rust
#[derive(Debug, Serialize, Deserialize)]
pub struct DialogueNode {
    pub npc_line: String,
    pub emotion: Emotion,
    pub choices: Vec<PlayerChoice>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct PlayerChoice {
    pub text: String,
    pub tone: Tone,
    pub outcome: String,
}

pub struct DialogueGenerator {
    backend: Arc<dyn LlmBackend>,
    fallback_dialogues: HashMap<String, Vec<DialogueNode>>,
}

impl DialogueGenerator {
    pub async fn generate(&self, context: &DialogueContext) -> DialogueNode {
        let prompt = build_dialogue_prompt(context);

        match self.backend.generate(
            &prompt,
            Some(DIALOGUE_GRAMMAR),  // GBNF constraint
            400,                      // max tokens
            0.08,                     // temperature
        ).await {
            Ok(raw_output) => {
                // Strip <think>...</think> tags if present
                let cleaned = strip_think_tags(&raw_output);
                // Parse JSON
                match serde_json::from_str::<DialogueNode>(&cleaned) {
                    Ok(node) => node,
                    Err(_) => self.get_fallback(&context.scene_type),
                }
            }
            Err(_) => self.get_fallback(&context.scene_type),
        }
    }
}

fn strip_think_tags(text: &str) -> String {
    // Remove <think>...</think> blocks, keep everything after
    let re = regex::Regex::new(r"<think>[\s\S]*?</think>").unwrap();
    re.replace_all(text, "").trim().to_string()
}
```

### 6.7 Model Download Flow

**`src-tauri/src/llm/model_manager.rs`**

```rust
pub struct ModelManager;

impl ModelManager {
    /// Check if model exists in app data directory
    pub fn model_exists(app_data_dir: &Path) -> bool {
        Self::model_path(app_data_dir).exists()
    }

    /// Download model from Hugging Face
    pub async fn download_model(
        app_data_dir: &Path,
        progress_callback: impl Fn(f64), // 0.0-1.0
    ) -> Result<PathBuf, ModelError> {
        let url = if cfg!(target_os = "macos") {
            "https://huggingface.co/LiquidAI/LFM2.5-1.2B-Thinking-MLX-8bit/..."
        } else {
            "https://huggingface.co/LiquidAI/LFM2.5-1.2B-Thinking-GGUF/resolve/main/LFM2.5-1.2B-Thinking-Q8_0.gguf"
        };
        // Download with progress reporting...
    }
}
```

### 6.8 Dialogue Triggers (Game Integration)

Wire dialogue generation into existing game events:

| Trigger | Scene Type | NPC | When |
|---------|-----------|-----|------|
| Player unhappy | Player morale meeting | The player | Morale drops below 40 |
| Parent complaint | Parent meeting | Parent NPC | Random event or morale-related |
| Agent contact | Agent negotiation | Agent NPC | Agent event fires |
| Board budget request | Board meeting | Board chairman | Scheduled quarterly |
| First team manager request | Manager meeting | First team manager | Wants your player |
| Coach conflict | Staff mediation | Two coaches | Random event |
| Scholarship decision | Player conversation | U16 player | Scholarship deadline period |
| Job interview | Interview | Club chairman | When applying for jobs |

### 6.9 Frontend: Dialogue UI

**`src/components/dialogue/DialogueView.tsx`**

- Full-screen or modal overlay
- NPC portrait area (silhouette + name/role badge)
- Speech bubble with NPC line + emotion indicator
- 3 response choice buttons with tone badges
- "NPC is thinking..." animation during generation (1-2 sec)
- Conversation history scroll (for multi-turn)
- Exit/end conversation button

**Design:**
- Dark overlay with focused dialogue area
- NPC portrait on left, speech on right
- Choice buttons below with hover effects
- Subtle animations: text typing effect for NPC lines, button slide-in

---

## Deliverables Checklist

- [ ] `LlmBackend` trait implemented with both backends
- [ ] Windows/Linux: llama-cpp-2 loads Q8_0 GGUF, generates with GBNF grammar
- [ ] macOS: Python sidecar loads MLX-8bit, generates via JSON-RPC
- [ ] Model download flow with progress bar on first run
- [ ] GBNF grammar produces valid dialogue JSON every time
- [ ] `<think>` tags stripped correctly from Thinking model output
- [ ] Fallback dialogues work when LLM fails
- [ ] Dialogue UI renders NPC line + 3 choices correctly
- [ ] Game events trigger dialogue at appropriate moments
- [ ] Multi-turn dialogue works (lazy branching on player choice)
- [ ] Performance: <3 sec generation time on CPU, <1 sec on GPU

---

## Key Files

```
src-tauri/src/llm/
  mod.rs, backend.rs, llamacpp.rs, mlx_sidecar.rs,
  prompt.rs, dialogue.rs, grammar.rs, model_manager.rs

sidecar/
  mlx_inference.py, requirements.txt, build_sidecar.sh

src/components/dialogue/
  DialogueView.tsx, DialogueChoice.tsx, NPCPortrait.tsx,
  ThinkingAnimation.tsx

src/stores/
  dialogueStore.ts
```
