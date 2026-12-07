# HY-MT မြန်မာ ဝဘ်စာမျက်နှာ ဘာသာပြန် Extension (Local GGUF)

[English README](README.md)

မိမိကွန်ပျူတာပေါ်တွင် local GGUF model ဖြင့် ဝဘ်စာမျက်နှာရှိ စာပိုဒ်များကို မြန်မာယူနီကုဒ်သို့ တိုက်ရိုက်ဘာသာပြန်ပေးသည့် Chrome / Brave Extension ဖြစ်ပါသည်။

---

## ၁။ `llama` ထည့်သွင်းခြင်း

```bash
curl -LsSf https://llama.app/install.sh | sh
```

## ၂။ Model ဒေါင်းလုဒ်လုပ်ခြင်း (`Hy-MT3-1.8B`)

```bash
mkdir -p "$HOME/Desktop/hf_models"
curl -L "https://huggingface.co/tencent/Hy-MT3-1.8B-GGUF/resolve/main/Hy-MT3-1.8B-Q4_K_M.gguf?download=true" \
  -o "$HOME/Desktop/hf_models/Hy-MT3-1.8B-Q4_K_M.gguf"
```

တိုက်ရိုက်ဒေါင်းလုဒ်လင့်ခ် — [Hy-MT3-1.8B-Q4_K_M.gguf](https://huggingface.co/tencent/Hy-MT3-1.8B-GGUF/resolve/main/Hy-MT3-1.8B-Q4_K_M.gguf?download=true)

## ၃။ Server ဖွင့်ခြင်း (Port `9931`)

အလွယ်တကူ ရွေးချယ်ဖွင့်ရန် script ကို အသုံးပြုနိုင်ပါသည်။

```bash
./run-llama.sh
```

သို့မဟုတ် တိုက်ရိုက် command ဖြင့် ဖွင့်နိုင်ပါသည်။

```bash
llama serve -m "$HOME/Desktop/hf_models/Hy-MT3-1.8B-Q4_K_M.gguf" \
  --host 127.0.0.1 --port 9931 \
  -c 8192 -ngl 99 \
  --temp 0.7 --top-p 0.6 --top-k 20 --repeat-penalty 1.05
```

- ဖုန်း သို့မဟုတ် LAN အတွင်းရှိ အခြားစက်မှ ချိတ်ဆက်ရန် `./run-llama.sh --lan` ကို အသုံးပြုပါ။
- GPU မရှိပါက `./run-llama.sh --cpu` ကို အသုံးပြုပါ။

## ၄။ Extension ထည့်သွင်းခြင်း (Chrome / Brave)

၁။ ဘရောက်ဇာတွင် `chrome://extensions` (သို့မဟုတ် `brave://extensions`) ကို ဖွင့်ပါ။  
၂။ ညာဘက်အပေါ်ရှိ **Developer mode** ကို ဖွင့်ပါ။  
၃။ **Load unpacked** ကို နှိပ်ပြီး ဤဖိုဒါ (`hy-mt-page-translator`) ကို ရွေးချယ်ပါ။

## ၅။ အသုံးပြုပုံ

၁။ ဘာသာပြန်လိုသော ဝဘ်စာမျက်နှာကို ဖွင့်ပြီး Extension အိုင်ကွန်ကို နှိပ်ပါ။  
၂။ Endpoint ကို `http://127.0.0.1:9931/v1/chat/completions` အတိုင်း ထားပါ။  
၃။ **Detect** ကို နှိပ်ပါက လက်ရှိဖွင့်ထားသော Server ၏ Model အမည်ကို အလိုအလျောက် ဖော်ပြပေးပါမည်။  
၄။ **Translate this page** ကို နှိပ်ပါ။ မျက်နှာပြင်ပေါ်တွင် မြင်နေရသော စာပိုဒ်များကို ဦးစားပေး ဘာသာပြန်ပေးပါမည်။

### ခလုတ်များ၏ လုပ်ဆောင်ချက်

- **Translate this page** — စာမျက်နှာကို ဘာသာပြန်ခြင်း စတင်ရန်။
- **Stop** — ဘာသာပြန်နေခြင်းကို ချက်ချင်းရပ်တန့်ရန် (Tab ပိတ်လိုက်ပါကလည်း အလိုအလျောက် ရပ်တန့်ပါသည်)။
- **Show / Hide** — ဘာသာပြန်စာသားများကို ဖျောက်ရန် / ပြန်ပြရန်။
- **Clear** — ဘာသာပြန်ထားသော စာသားအားလုံးကို ဖျက်ပြီး အစမှ ပြန်လည်ဘာသာပြန်ရန်။
