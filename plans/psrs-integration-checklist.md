# PSRS 编解码模块集成清单

> 编解码模块运行所需的依赖关系与接口契约

---

## 一、编码器（PSRSEncoder）依赖清单

### 输入数据来源

编码器需要从 `finishSession()` 函数获取完整的会话数据，必须包含以下字段：

```javascript
const reportData = {
  // 基础信息
  name: string,              // 从 localStorage.getItem('user_name') 获取
  earned: number,            // 实得分
  total: number,             // 满分
  timeSpent: number,         // 答题用时（秒）
  startTime: number,         // Date.now() 时间戳（毫秒）
  
  // 会话配置
  mode: string,              // state.mode，如 'exam', 'random-1way'
  selectedSets: number[],    // state.selectedSets，题集索引数组
  
  // 题目与答案
  questions: Array<{         // state.questions
    id: number,              // 题目在题集内的 ID
    type: string,            // 'single' | 'judge' | 'multiple' | 'short'
    // ... 其他字段（编码器不需要）
  }>,
  
  answers: Object,           // state.answers，格式：{[idx: number]: value}
                             // - single/judge: number (0-3)
                             // - multiple: number[] (sorted)
                             // - short: string
  
  answersScore: Object       // state.answersScore，格式：{[idx: number]: score}
                             // 简答题的模糊得分（0-10）
};
```

### 依赖的全局变量

```javascript
window.questionSets        // 全局题库数组（用于查找题目）
MSSP_MODE_INDEX           // 模式名称 → 索引映射（js/config.js）
MSSP_INTERNAL_SECRET      // 可选，HMAC 密钥（js/secret.js）
```

### 需要暴露的接口

```javascript
// 在 js/psrs-codec.js 中暴露全局函数
window.PSRSEncoder = class {
  static async encode(reportData) {
    // 返回 Promise<string>（Base64url 编码字符串）
  }
}
```

---

## 二、解码器（PSRSDecoder）依赖清单

### 输入数据来源

解码器从 URL 参数 `?mssp=<encoded_string>` 获取编码字符串：

```javascript
const urlParams = new URLSearchParams(window.location.search);
const encodedString = urlParams.get('mssp');
```

### 依赖的全局变量

```javascript
window.questionSets        // 全局题库数组（用于重建题目池）
MSSP_MODE_NAME            // 索引 → 模式名称映射（js/config.js）
MSSP_INTERNAL_SECRET      // 可选，HMAC 密钥（js/secret.js）
```

### 需要暴露的接口

```javascript
// 在 js/psrs-codec.js 中暴露全局函数
window.PSRSDecoder = class {
  static async decode(encodedString) {
    // 返回 Promise<{ok, data, error}>
    return {
      ok: boolean,
      data: {
        name: string,
        earned: number,
        total: number,
        timeSpent: number,
        startTimestamp: number,    // 毫秒级时间戳（重建）
        modeIdx: number,
        modeLabel: string,
        selectedSets: number[],
        poolIndices: number[],     // 题目在池中的位置索引
        questions: Array,          // 重建的题目对象数组
        answers: Object,           // 重建的答案字典
        answersScore: Object       // 重建的简答题得分字典
      } | null,
      error: string | null
    };
  }
}
```

---

## 三、调用方需要修改的文件

### 3.1 `js/quiz-memo.js` 的 `finishSession()`

**当前状态：** 二维码生成被注释

```javascript
// 4. 渲染报表（已禁用：等待重构）
// requestAnimationFrame(() => {
//     renderMSSPReport(name, earned, timeSpent);
// });
console.log('[成绩单] 二维码功能已禁用，等待重构');
```

**需要改为：**

```javascript
// 4. 渲染报表（PSRS v2 重构版）
requestAnimationFrame(() => {
    renderMSSPReport({
        name: name,
        earned: earned,
        total: total,
        timeSpent: timeSpent,
        startTime: state.startTime,  // 传入原始时间戳
        mode: state.mode,
        selectedSets: state.selectedSets,
        questions: state.questions,
        answers: state.answers,
        answersScore: state.answersScore
    });
});
```

**关键变更：**
- ✅ 从 `renderMSSPReport(name, score, time)` 三参数改为单个 `reportData` 对象
- ✅ 传入完整的 `state` 数据，包括 `selectedSets`、`questions`、`answers`

---

### 3.2 `js/mssp.js` 的 `renderMSSPReport()`

**当前状态：** 占位实现

```javascript
async function renderMSSPReport(name, score, timeSpent) {
    console.log('[成绩单] 功能待实现', {name, score, timeSpent});
    // ... 仅显示基础信息，不生成二维码
}
```

**需要改为：**

```javascript
async function renderMSSPReport(reportData) {
    console.log('[成绩单] PSRS v2 编码中...', reportData);
    
    // 1. 调用编码器
    let encodedString;
    try {
        encodedString = await PSRSEncoder.encode(reportData);
    } catch (err) {
        console.error('[成绩单] 编码失败:', err);
        showAlert('成绩单生成失败：' + err.message, '错误');
        return;
    }
    
    // 2. 显示基础信息（保留原逻辑）
    const reportName = document.getElementById('report-name');
    const reportScore = document.getElementById('report-score');
    const reportMode = document.getElementById('report-mode');
    const reportTime = document.getElementById('report-time');
    
    if (reportName) reportName.innerText = reportData.name;
    if (reportScore) reportScore.innerText = reportData.earned;
    if (reportMode) {
        const modeIdx = MSSP_MODE_INDEX[reportData.mode] || 0;
        reportMode.innerText = MSSP_MODE_NAME[modeIdx] || reportData.mode;
    }
    
    const now = new Date();
    const pad = (n) => n.toString().padStart(2, '0');
    const timeStr = `${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
    if (reportTime) reportTime.innerText = timeStr;
    
    // 3. 生成二维码 URL
    const qrUrl = `${window.location.origin}${window.location.pathname}?mssp=${encodedString}`;
    
    // 4. 渲染二维码
    const qrContainer = document.getElementById('qrcode-container');
    if (qrContainer && typeof QRCode !== 'undefined') {
        qrContainer.innerHTML = ''; // 清空占位信息
        new QRCode(qrContainer, {
            text: qrUrl,
            width: 224,
            height: 224,
            colorDark: '#1e293b',
            colorLight: '#ffffff',
            correctLevel: QRCode.CorrectLevel.M
        });
    }
    
    // 5. 显示指纹（可选：视觉指纹绘制）
    const fingerprintLabel = document.getElementById('report-fingerprint');
    if (fingerprintLabel) {
        fingerprintLabel.innerText = encodedString.substring(0, 16) + '...';
    }
    
    console.log('[成绩单] 二维码生成成功，编码长度:', encodedString.length, 'chars');
}
```

**关键依赖：**
- ✅ 引入 `lib/qrcode.min.js`（在 `index.html` 中）
- ✅ 引入 `js/psrs-codec.js`（在 `index.html` 中，需在 `mssp.js` 之前）
- ✅ 全局变量 `MSSP_MODE_INDEX` 和 `MSSP_MODE_NAME`（已存在于 `js/config.js`）

---

### 3.3 `js/mssp.js` 的 `runMSSPVerification()`

**当前状态：** 占位实现

```javascript
async function runMSSPVerification(code) {
    console.log('[验证] 功能待实现', code);
    showAlert('二维码验证功能正在重构中，暂时不可用。', '功能提示');
}
```

**需要改为：**

```javascript
async function runMSSPVerification(code) {
    console.log('[验证] PSRS v2 解码中...', code);
    
    // 1. 调用解码器
    let result;
    try {
        result = await PSRSDecoder.decode(code);
    } catch (err) {
        console.error('[验证] 解码失败:', err);
        showAlert('验证失败：' + err.message, '错误');
        return;
    }
    
    if (!result.ok) {
        console.error('[验证] 解码错误:', result.error);
        showAlert('验证失败：' + result.error, '错误');
        return;
    }
    
    // 2. 切换到验证结果视图
    switchView('verify-result');
    
    // 3. 渲染验证结果
    const data = result.data;
    
    // 填充头部信息
    document.getElementById('v-name').innerText = data.name;
    document.getElementById('v-mode').innerText = data.modeLabel;
    document.getElementById('v-score').innerText = data.earned;
    document.getElementById('v-accuracy').innerText = 
        Math.round((data.earned / data.total) * 100) + '%';
    document.getElementById('v-time').innerText = data.timeSpent + 's';
    document.getElementById('v-date').innerText = 
        new Date(data.startTimestamp).toLocaleString('zh-CN');
    
    // 4. 重算得分验证完整性
    let recalcScore = 0;
    const errors = [];
    data.questions.forEach((q, idx) => {
        const userAns = data.answers[idx];
        const isCorrect = checkCorrect(q, userAns);
        
        if (q.type === 'short') {
            const score = data.answersScore[idx] || 0;
            recalcScore += score;
            if (score < getPoints('short')) {
                errors.push({idx, question: q, userAns});
            }
        } else {
            if (isCorrect) {
                recalcScore += getPoints(q.type);
            } else {
                errors.push({idx, question: q, userAns});
            }
        }
    });
    
    // 5. 篡改检测
    if (Math.abs(recalcScore - data.earned) > 0.5) {
        document.getElementById('v-tamper-warn').classList.remove('hidden');
        console.warn('[验证] 得分不匹配，可能被篡改', {
            encoded: data.earned,
            recalc: recalcScore
        });
    }
    
    // 6. 渲染题目列表（调用 renderVerifiedQuestions）
    renderVerifiedQuestions(errors, data.total, data.selectedSets, 
        data.poolIndices, data.modeIdx);
    
    console.log('[验证] 验证完成，共', data.questions.length, '题，错题', errors.length, '题');
}
```

**关键依赖：**
- ✅ `checkCorrect(q, userAns)` 函数（已存在于项目中）
- ✅ `getPoints(type)` 函数（已存在于项目中）
- ✅ `switchView(viewName)` 函数（已存在于项目中）
- ✅ `renderVerifiedQuestions()` 函数（需要在 `mssp.js` 中完整实现）

---

### 3.4 `js/app.js` 的初始化逻辑

**当前状态：** 验证功能被禁用

```javascript
const msspCode = urlParams.get('mssp');
if (msspCode) {
    // 延迟一点等页面和 Lucide 图标加载完
    // setTimeout(() => runMSSPVerification(msspCode), 800);
    console.warn('[验证] MSSP验证功能已禁用，URL参数将被忽略');
}
```

**需要改为：**

```javascript
const msspCode = urlParams.get('mssp');
if (msspCode) {
    // 延迟一点等页面和 Lucide 图标加载完
    setTimeout(() => runMSSPVerification(msspCode), 800);
}
```

**关键变更：**
- ✅ 重新启用 `runMSSPVerification()` 调用

---

### 3.5 `index.html` 的脚本引入顺序

**当前状态：** qrcode.min.js 被注释

```html
<!-- 其他库 -->
<!-- 二维码库已移除，等待重构 -->
<!-- <script src="lib/qrcode.min.js"></script> -->
```

**需要改为：**

```html
<!-- 其他库 -->
<!-- 二维码库（PSRS v2 重构版） -->
<script src="lib/qrcode.min.js"></script>

<!-- 密钥配置 (Git 忽略) -->
<script src="js/secret.js"></script>

<!-- 应用模块（按依赖顺序） -->
<script src="js/config.js"></script>
<script src="js/state.js"></script>
<script src="js/question-utils.js"></script>
<script src="js/ui.js"></script>
<script src="js/dashboard.js"></script>
<script src="js/mistakes.js"></script>
<script src="js/settings.js"></script>
<script src="js/quiz-memo.js"></script>
<script src="js/quiz-scroll.js"></script>
<script src="js/quiz-engine.js"></script>
<script src="js/psrs-codec.js"></script>    <!-- 新增，必须在 mssp.js 之前 -->
<script src="js/mssp.js"></script>
<script src="js/app.js"></script>
```

**关键变更：**
- ✅ 重新启用 `lib/qrcode.min.js`
- ✅ 新增 `js/psrs-codec.js`，放在 `js/mssp.js` 之前

---

## 四、辅助函数与工具

### 4.1 需要确保存在的辅助函数

这些函数已存在于项目中，编解码模块会调用它们：

```javascript
// js/config.js
var MSSP_MODE_INDEX = {
    'sequential-2way': 1, 'sequential-1way': 2,
    'random-2way': 3, 'random-1way': 4,
    'memorize': 5, 'speed': 6, 'exam': 7,
    'random-2way-draw': 8, 'random-1way-draw': 9
};

var MSSP_MODE_NAME = {
    1: '顺序双向', 2: '顺序单向', 3: '随机双向', 4: '随机单向',
    5: '背简答题', 6: '秒题训练', 7: '模拟考试',
    8: '双向随机抽选', 9: '单向随机抽选'
};

var SCORE_RULES = { 
    single: 1, judge: 1, multiple: 3, short: 10 
};

// 获取题目分值
function getPoints(type) {
    return SCORE_RULES[type] || 0;
}

// 检查答案正确性
function checkCorrect(q, userAns) {
    if (q.type === 'single' || q.type === 'judge') {
        return q.answer === userAns;
    } else if (q.type === 'multiple') {
        if (!Array.isArray(userAns)) return false;
        return JSON.stringify(q.answer.sort()) === 
               JSON.stringify(userAns.sort());
    }
    return false; // short 不在这里判断
}

// 简答题模糊评分
function calculateFuzzyScore(reference, userAnswer) {
    // ... 已有实现
}
```

### 4.2 题目池重建函数（新增）

在 `js/psrs-codec.js` 中需要一个工具函数：

```javascript
/**
 * 根据 selectedSets 重建题目池
 * @param {number[]} selectedSets - 题集索引数组
 * @returns {Array} 题目池（拼接后的题目数组）
 */
function rebuildQuestionPool(selectedSets) {
    const pool = [];
    selectedSets.forEach(setIdx => {
        if (questionSets[setIdx] && questionSets[setIdx].items) {
            pool.push(...questionSets[setIdx].items);
        }
    });
    return pool;
}
```

---

## 五、错误处理策略

### 5.1 编码错误

```javascript
try {
    const encoded = await PSRSEncoder.encode(reportData);
} catch (err) {
    console.error('[编码错误]', err);
    // 降级策略：显示占位二维码或提示用户
    showAlert('成绩单生成失败，请稍后重试', '错误');
}
```

### 5.2 解码错误

```javascript
try {
    const result = await PSRSDecoder.decode(encodedString);
    if (!result.ok) {
        throw new Error(result.error);
    }
} catch (err) {
    console.error('[解码错误]', err);
    // 降级策略：尝试旧版 MSSP 格式（可选）
    showAlert('二维码格式不支持或已损坏', '验证失败');
}
```

### 5.3 题目池不匹配

解码端可能遇到题目池与编码端不一致（如题库更新）：

```javascript
// 在解码时检查
const pool = rebuildQuestionPool(data.selectedSets);
if (pool.length === 0) {
    return {
        ok: false,
        error: '题库不匹配：无法找到对应题集'
    };
}
```

---

## 六、测试检查点

实现完成后，需要测试以下场景：

- [ ] **场景 1**：顺序刷题 10 题，生成二维码，扫码验证
- [ ] **场景 2**：随机抽选 20 题，生成二维码，扫码验证
- [ ] **场景 3**：模拟考试 100 题，生成二维码，扫码验证
- [ ] **场景 4**：包含简答题的混合模式，验证得分重算
- [ ] **场景 5**：跨题集随机抽选，验证 poolIdx 定位正确性
- [ ] **场景 6**：修改 URL 参数（篡改测试），验证完整性检查
- [ ] **场景 7**：1300 题极限场景（如果可能）

---

## 七、总结：修改文件清单

| 文件 | 改动类型 | 优先级 |
|------|----------|--------|
| `js/psrs-codec.js` | **新建** | P0（核心） |
| `js/mssp.js` | 重写 2 个函数 | P0（核心） |
| `js/quiz-memo.js` | 修改 1 处调用 | P0（必须） |
| `js/app.js` | 取消 1 处注释 | P0（必须） |
| `index.html` | 新增 2 行引用 | P0（必须） |

**总计：5 个文件，约 800 行新代码（主要在 psrs-codec.js）**
