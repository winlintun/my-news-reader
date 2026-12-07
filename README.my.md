# HY-MT မြန်မာ ဝဘ်စာမျက်နှာ ဘာသာပြန် Extension (Local GGUF)

[English README](README.md)

ဤ repository ရှိ Manifest V3 extension သည် Linux server ပေါ်က `llama-server` နှင့် `Hy-MT3-1.8B-Q8_0.gguf` ကို အသုံးပြုပြီး ဝဘ်စာမျက်နှာရှိ စာပိုဒ်၊ ခေါင်းစဉ်နှင့် စာရင်းများကို မြန်မာယူနီကုဒ်သို့ ဘာသာပြန်ပေးပါသည်။ စာမျက်နှာပေါ်ရှိ **မြန်မာဘာသာပြန်** ခလုတ်ကို အသုံးပြုနိုင်ပြီး Desktop popup အစား Android တွင်လည်း page control ဖြင့် စတင်နိုင်ရန် ပြင်ဆင်ထားပါသည်။

> သတိပြုရန် — ဘာသာပြန်ရန်နှိပ်သည့်အခါ ရွေးချယ်ထားသော စာသားသည် Cloudflare Tunnel မှတစ်ဆင့် Linux server သို့ ပို့ဆောင်မည်။ Inference သည် သင့် Linux စက်ပေါ်တွင်သာ လုပ်ဆောင်သော်လည်း Tunnel ကြောင့် စာသားသည် Cloudflare ကွန်ရက်လမ်းကြောင်းကို ဖြတ်သန်းရသည်။

## ၁။ Linux Server တွင် model နှင့် `llama-server` ပြင်ဆင်ခြင်း

`llama.cpp` ကို တပ်ဆင်ပြီး `llama` သို့မဟုတ် `llama-server` ကို PATH ထဲတွင် ရှိစေပါ။ ဤ project ၏ `run-llama.sh` က `llama serve` သို့မဟုတ် `llama-server` ကို အလိုအလျောက် ရှာဖွေသုံးနိုင်ပါသည်။

```bash
curl -LsSf https://llama.app/install.sh | sh
mkdir -p "$HOME/hf_models"
curl -L 'https://huggingface.co/tencent/Hy-MT3-1.8B-GGUF/resolve/main/Hy-MT3-1.8B-Q8_0.gguf?download=true' \
  -o "$HOME/hf_models/Hy-MT3-1.8B-Q8_0.gguf"
```

CPU-only Linux server တွင် စမ်းသပ်ရန် (GPU ရှိပါက `--cpu` ကို ဖယ်ပါ):

```bash
cd /path/to/hy-mt-page-translator
MODELS_DIR="$HOME/hf_models" ./run-llama.sh Hy-MT3-1.8B-Q8_0.gguf --cpu --threads 4
```

`run-llama.sh` ၏ ပုံမှန်တန်ဖိုးမှာ port `9931`, host `127.0.0.1`, `--parallel 1` ဖြစ်သည်။ Cloudflare Tunnel သုံးမည်ဆိုပါက `--lan` မသုံးပါနှင့်။ Model server သည် loopback (`127.0.0.1`) ပေါ်တွင်သာ နားထောင်နေသည့်အတွက် LAN/အင်တာနက်မှ တိုက်ရိုက်မဖွင့်ထားပါ။

### Linux Server တွင် Background Service (`systemd`) အဖြစ် အမြဲ run ထားခြင်း

Server reboot ဖြစ်လျှင်လည်း အလိုအလျောက် ပြန်တက်စေရန် ပါဝင်သော `hy-mt-llama.service` ကို သုံးနိုင်ပါသည်။

```bash
sudo cp hy-mt-llama.service /etc/systemd/system/hy-mt-llama.service
# User, WorkingDirectory, MODELS_DIR နှင့် --cpu / --threads ကို မိမိ server အတိုင်း ပြင်ပါ
sudo nano /etc/systemd/system/hy-mt-llama.service
sudo systemctl daemon-reload
sudo systemctl enable --now hy-mt-llama.service
sudo systemctl status hy-mt-llama.service
```

စက်ပေါ်မှ API ကို စစ်ရန်:

```bash
curl http://127.0.0.1:9931/v1/models
```

`llama-server` သည် အလုပ်လုပ်နေပြီး `/v1/models` မှ model ID ပြန်ပေးရပါမည်။

## ၂။ Cloudflare Tunnel နှင့် Access ကာကွယ်မှု

Router တွင် port forwarding ထည့်ရန် မလိုပါ။ `cloudflared` သည် Linux server မှ Cloudflare သို့ outbound tunnel ဖွင့်ပြီး hostname တောင်းဆိုချက်များကို loopback API (`http://127.0.0.1:9931`) သို့ ပို့ပေးမည်။

1. Cloudflare Dashboard → **Zero Trust** → **Networks > Tunnels** တွင် tunnel တစ်ခုဖန်တီးပါ။ Linux server တွင် ပြသပေးသော `cloudflared` install/run command ကို အသုံးပြုပါ။
2. Tunnel ၏ **Published application route** (သို့မဟုတ် Public Hostname) ထည့်ပါ။ ဥပမာ `translate.example.com` ကို Service `http://127.0.0.1:9931` သို့ ညွှန်ပါ။
3. ထို hostname အတွက် Cloudflare Zero Trust → **Access > Applications** တွင် Self-hosted application တစ်ခုဖန်တီးပြီး **Service Auth** action ပါသော policy တစ်ခု ထည့်ပါ။ Policy တွင် **Service Token** selector ဖြင့် သင်ဖန်တီးမည့် token ကို ရွေးပါ။ Browser အသုံးပြုသူများအတွက် login-only policy မဟုတ်ဘဲ extension က HTTP header ဖြင့် ပေးပို့နိုင်သော Service Auth policy ကို ဤ setup တွင်သုံးပါ။
4. **Access > Service Auth > Service Tokens** တွင် token အသစ်ဖန်တီးပါ။ ဖန်တီးစဉ်ပြသသော Client ID နှင့် Client Secret ကို လုံခြုံစွာမှတ်ထားပါ။ Secret ကို နောက်မှပြန်ကြည့်၍မရနိုင်ပါ; ပျောက်လျှင် rotate/revoke လုပ်ပြီး token အသစ်ဖန်တီးပါ။
5. `llama-server` ကို `127.0.0.1:9931` တွင် ဆက်လက် run ထားပါ။ Firewall/router ပေါ်တွင် public inbound port ဖွင့်ရန်၊ port forward လုပ်ရန်၊ `--lan` သုံးရန် မလိုပါ။

> Access token သည် အရည်အသွေးမြင့် လျှို့ဝှက် credential ဖြစ်သည်။ Extension storage ထဲတွင် browser profile အတွက် သိမ်းထားသော်လည်း မိမိစက်ကို ကာကွယ်ပါ။ Token ပါသော extension ကို အများသို့ မတင်ပါနှင့်; GitHub သို့မဟုတ် ZIP ထဲတွင် မထည့်ပါနှင့်။ Token ပေါက်ကြားလျှင် revoke/rotate လုပ်ပါ။

## ၃။ Extension ထည့်သွင်းခြင်းနှင့် ပြင်ဆင်ခြင်း

### Computer (Chrome / Brave)

1. ဤ repository ဖိုဒါ (`hy-mt-page-translator`) ကို ရယူပြီး `chrome://extensions` (သို့မဟုတ် `brave://extensions`) ကိုဖွင့်ပါ။
2. **Developer mode** ဖွင့်ပြီး **Load unpacked** ကိုနှိပ်ကာ project ဖိုဒါကိုရွေးပါ။
3. Extension သည် စာမျက်နှာပေါ်တွင် floating translate control ပြရန် HTTP/HTTPS ဝဘ်ဆိုက်များအပေါ် access လိုအပ်သည်။ Browser ပြသသည့် “all sites” သို့မဟုတ် site access ခွင့်ပြုချက်ကို သေချာစစ်ပြီး မိမိယုံကြည်သောစာမျက်နှာများတွင်သာ အသုံးပြုပါ။
4. Extension icon ကိုနှိပ်ကာ popup တွင် သတ်မှတ်နိုင်သလို စာမျက်နှာပေါ်မှ **Settings** ကိုဖွင့်နိုင်ပါသည်။
5. Local-only စမ်းသပ်ရာတွင် Endpoint ကို `http://127.0.0.1:9931/v1/chat/completions` ထားပါ (Linux server နှင့် extension အတူတူစက်ပေါ်ရှိရမည်)။ Tunnel အသုံးပြုပါက `https://translate.example.com/v1/chat/completions` ကဲ့သို့ ကိုယ့် hostname ကိုသုံးပါ။
6. Access ကာကွယ်ထားလျှင် **Cloudflare Access credentials** တွင် Client ID နှင့် Client Secret နှစ်ခုလုံး ထည့်ပါ။ **Detect** (သို့မဟုတ် Settings ရှိ **Save and test server**) ဖြင့် `/v1/models` စမ်းပါ; အောင်မြင်ပြီးမှ **Translate this page** နှိပ်ပါ။

### Android (Brave)

Android Chrome သည် ပုံမှန် Chrome extension များကို မထောက်ပံ့ပါ။ Brave Android extension စွမ်းဆောင်ရည်သည် experimental ဖြစ်ပြီး browser version/flag အပေါ် မူတည်သည်။ ၂၀၂၆-၁၂-၀၇ ရက်စွဲအရ Brave Beta တွင် `brave://flags/#brave-android-extensions` ဖြင့် စမ်းသပ်နိုင်သော်လည်း phone တွင် extension toolbar/popup ကို ဝင်ရောက်ရန် UI မပြည့်စုံနိုင်ပါ။ Tablet/foldable များတွင် UI ပိုကောင်းနိုင်သည်; စက်နှင့် version အလိုက် ကွာခြားပါသည်။

ဖုန်းပေါ်တွင် Brave Beta/တပ်ဆင်ထားသည့် extension build က `.crx` သွင်းခြင်းကို ပံ့ပိုးပါက extension ကို ထည့်သွင်းပြီး ဝဘ်စာမျက်နှာကိုဖွင့်ပါ။ Page ပေါ်ရှိ **မြန်မာဘာသာပြန်** floating button ဖြင့် ဘာသာပြန်စတင်နိုင်ပြီး floating panel ရှိ **Settings** ဖြင့် endpoint နှင့် Access token ကို ထည့်နိုင်သည်။

## ၄။ အသုံးပြုမှုနှင့် ပြဿနာဖြေရှင်းခြင်း

- Page ၏ **မြန်မာဘာသာပြန်** ခလုတ်ကိုနှိပ်၍ စာမျက်နှာဘာသာပြန်ခြင်း စတင်ပါ။ Popup မှလည်း **Translate this page** ကိုသုံးနိုင်သည်။
- **Stop**, **Show/Hide**, **Clear** ကို page panel သို့မဟုတ် popup မှ အသုံးပြုနိုင်သည်။
- Tunnel hostname မှ `/v1/models` ကို **Save and test server** ဖြင့်စမ်းနိုင်သည်။ Hostname ကိုတိုက်ရိုက်ဖွင့်ရာတွင် Access denial ပြခြင်းသည် token header မပါသည့် browser direct visit ဖြစ်နိုင်သည်; extension မှ test လုပ်ပါ။
- **HTTP 403**: Access app/policy တွင် Service Auth + မှန်ကန်သော Service Token ကိုရွေးထားသလား၊ Client ID/Secret မှန်သလား စစ်ပါ။
- **Failed to fetch / timeout**: Linux server တွင် `curl http://127.0.0.1:9931/v1/models` အရင်စမ်းပါ၊ Tunnel connector အလုပ်လုပ်/hostname route မှန်/extension website permissions ရှိမရှိစစ်ပါ။
- **Port already in use**: `9931` ကို အခြား process သုံးနေပါက `./run-llama.sh Hy-MT3-1.8B-Q8_0.gguf --port 9932` သုံးပြီး Tunnel route နှင့် extension endpoint ကိုလည်း `9932` ဖြင့်ပြင်ပါ။

## ကိုယ်ရေးအချက်အလက်နှင့် ကန့်သတ်ချက်များ

Extension သည် page မှ စာသားအပိုင်းများကိုသာ model API သို့ပို့သည်; page URL, cookies, သို့မဟုတ် HTML တစ်မျက်နှာလုံးကို translation request ထဲ မထည့်ပါ။ သို့သော် Tunnel အသုံးပြုလျှင် အဆိုပါ စာသားများသည် Cloudflare ကွန်ရက်မှ ဖြတ်သန်းမည်။ စာမျက်နှာရှိ `p`, heading, `li` စာသားအများစုကိုသာ ကိုင်တွယ်ပြီး PDF/image/canvas နှင့် custom layout အချို့ကို မဖတ်နိုင်ပါ။

## ကိုးကားလင့်ခ်များ

- [Tencent Hy-MT3 GGUF model](https://huggingface.co/tencent/Hy-MT3-1.8B-GGUF)
- [Cloudflare Tunnel စတင်အသုံးပြုခြင်း](https://developers.cloudflare.com/tunnel/get-started/) နှင့် [Published application route](https://developers.cloudflare.com/tunnel/routing/)
- [Cloudflare Access Service Tokens](https://developers.cloudflare.com/cloudflare-one/access-controls/service-credentials/service-tokens/) နှင့် [Access policies](https://developers.cloudflare.com/cloudflare-one/access-controls/policies/)
- [Brave Android extensions status](https://github.com/brave/brave-browser/issues/59354)
