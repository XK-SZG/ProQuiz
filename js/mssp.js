// ============================================
// MSSP 模块 - PSRS v2 重构版
// ============================================
// 二维码成绩单生成与验证
// 使用 PSRS v2 编解码协议实现极高压缩比
//
// 重构日期: 2026-06-24
// 版本: v2.0
// ============================================

/**
 * 数据结构定义（保留用于参考）
 */
const MSSP_DATA_STRUCTURE = {
    // 成绩单数据格式
    reportData: {
        name: String,           // 学生姓名
        earned: Number,         // 实得分
        total: Number,          // 满分
        timeSpent: Number,      // 用时（秒）
        startTime: Number,      // 开始时间戳（毫秒）
        mode: String,           // 练习模式
        selectedSets: Array,    // 选择的题集索引
        questions: Array,       // 题目对象数组
        answers: Object,        // 答案对象 {idx: answer}
        answersScore: Object    // 简答题得分 {idx: score}
    },
    
    // 验证结果格式
    verifyResult: {
        ok: Boolean,
        data: {
            name: String,
            earned: Number,
            total: Number,
            timeSpent: Number,
            startTimestamp: Number,
            modeIdx: Number,
            modeLabel: String,
            selectedSets: Array,
            poolIndices: Array,
            questions: Array,
            answers: Object,
            answersScore: Object
        },
        error: String
    }
};

/**
 * 格式化时长
 * @param {number} seconds 秒数
 * @returns {string} 格式化的时长字符串
 */
function formatDuration(seconds) {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return m > 0 ? `${m}分${s}秒` : `${s}秒`;
}

/**
 * 渲染成绩单（PSRS v2 版本）
 * @param {Object} reportData 完整的成绩单数据对象
 */
async function renderMSSPReport(reportData) {
    console.log('[成绩单] PSRS v2 编码中...', reportData);
    
    // 1. 调用 PSRS 编码器
    let encodedString;
    try {
        if (typeof PSRSEncoder === 'undefined') {
            throw new Error('PSRSEncoder 未加载，请检查 psrs-codec.js 是否正确引入');
        }
        encodedString = await PSRSEncoder.encode(reportData);
    } catch (err) {
        console.error('[成绩单] 编码失败:', err);
        if (typeof showAlert === 'function') {
            showAlert('成绩单生成失败：' + err.message, '编码错误');
        } else {
            alert('成绩单生成失败：' + err.message);
        }
        return;
    }
    
    // 2. 显示基础信息
    const reportName = document.getElementById('report-name');
    const reportScore = document.getElementById('report-score');
    const reportMode = document.getElementById('report-mode');
    const reportTime = document.getElementById('report-time');
    const fingerprintLabel = document.getElementById('report-fingerprint');
    
    if (reportName) reportName.innerText = reportData.name || '学生';
    if (reportScore) reportScore.innerText = reportData.earned || 0;
    
    // 显示模式名称
    if (reportMode) {
        const modeIdx = (typeof MSSP_MODE_INDEX !== 'undefined' && reportData.mode) 
            ? (MSSP_MODE_INDEX[reportData.mode] || 0) 
            : 0;
        const modeName = (typeof MSSP_MODE_NAME !== 'undefined') 
            ? (MSSP_MODE_NAME[modeIdx] || reportData.mode) 
            : reportData.mode;
        reportMode.innerText = modeName;
    }
    
    // 显示时间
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
        
        try {
            // 创建二维码（透明背景，让动态画布透过）
            new QRCode(qrContainer, {
                text: qrUrl,
                width: 512,
                height: 512,
                colorDark: '#000000',
                colorLight: 'rgba(255, 255, 255, 0)', // 透明背景
                correctLevel: QRCode.CorrectLevel.M
            });
            
            // 添加视觉指纹覆盖层（随机图案，抗截图）
            setTimeout(() => {
                const canvas = qrContainer.querySelector('canvas');
                if (canvas) {
                    const ctx = canvas.getContext('2d');
                    
                    // 禁用图像平滑，保持二维码清晰
                    ctx.imageSmoothingEnabled = false;
                    ctx.mozImageSmoothingEnabled = false;
                    ctx.webkitImageSmoothingEnabled = false;
                    ctx.msImageSmoothingEnabled = false;
                    
                    const w = canvas.width;
                    const h = canvas.height;
                    
                    // 基于编码字符串生成伪随机数种子
                    let seed = 0;
                    for (let i = 0; i < Math.min(encodedString.length, 20); i++) {
                        seed += encodedString.charCodeAt(i);
                    }
                    
                    // 伪随机数生成器
                    const random = () => {
                        seed = (seed * 9301 + 49297) % 233280;
                        return seed / 233280;
                    };
                    
                    // 绘制半透明噪点覆盖层
                    ctx.globalAlpha = 0.08;
                    for (let i = 0; i < 100; i++) {
                        const x = random() * w;
                        const y = random() * h;
                        const r = 1 + random() * 2;
                        ctx.beginPath();
                        ctx.arc(x, y, r, 0, Math.PI * 2);
                        ctx.fillStyle = random() > 0.5 ? '#000' : '#fff';
                        ctx.fill();
                    }
                    ctx.globalAlpha = 1;
                }
            }, 100);
            
            // 控制台打印二维码链接（便于调试）
            console.log('%c[PSRS 二维码链接]', 'color: #10b981; font-weight: bold; font-size: 14px');
            console.log(qrUrl);
            console.log('%c复制上方链接即可分享成绩单', 'color: #6b7280; font-size: 12px');
            
        } catch (qrErr) {
            console.error('[成绩单] 二维码生成失败:', qrErr);
            qrContainer.innerHTML = `
                <div class="flex flex-col items-center justify-center h-full text-slate-400">
                    <i data-lucide="alert-circle" class="w-16 h-16 mb-3 opacity-30"></i>
                    <p class="text-sm font-medium">二维码生成失败</p>
                </div>
            `;
            if (window.lucide) lucide.createIcons();
        }
    } else if (qrContainer) {
        // QRCode 库未加载，显示提示
        qrContainer.innerHTML = `
            <div class="flex flex-col items-center justify-center h-full text-slate-400">
                <i data-lucide="qr-code" class="w-16 h-16 mb-3 opacity-30"></i>
                <p class="text-sm font-medium">QRCode 库未加载</p>
                <p class="text-xs mt-1">请检查 lib/qrcode.min.js</p>
            </div>
        `;
        if (window.lucide) lucide.createIcons();
    }
    
    // 5. 显示指纹（编码字符串的前 24 字符）
    if (fingerprintLabel) {
        fingerprintLabel.innerText = encodedString.substring(0, 24) + '...';
        fingerprintLabel.title = `完整编码: ${encodedString}`;
    }
    
    // 6. 绘制安全画布视觉指纹（防截图水印）
    requestAnimationFrame(() => {
        drawSecurityCanvas(encodedString);
    });
    
    console.log('[成绩单] 二维码生成成功', {
        编码长度: encodedString.length,
        URL长度: qrUrl.length,
        题目数: reportData.questions.length
    });
}

/**
 * 全局变量：安全画布动画ID
 */
var securityAnimId = null;

/**
 * 绘制安全画布视觉指纹（持续动画版）
 * 在成绩单卡片背景持续叠加随机图形，每一帧都不同
 * @param {string} encodedString PSRS 编码字符串（用作随机种子）
 */
function drawSecurityCanvas(encodedString) {
    const canvas = document.getElementById('security-canvas');
    if (!canvas) {
        console.warn('[视觉指纹] 未找到 security-canvas 元素');
        return;
    }
    
    // 设置画布物理尺寸
    canvas.width = canvas.offsetWidth || 350;
    canvas.height = canvas.offsetHeight || 500;
    
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    
    // 基于编码字符串生成初始随机种子
    let seed = 0;
    for (let i = 0; i < Math.min(encodedString.length, 50); i++) {
        seed += encodedString.charCodeAt(i) * (i + 1);
    }
    seed = (seed ^ Date.now()) >>> 0; // 混入时间戳确保每次不同
    
    // LCG 伪随机数生成器
    const lcg = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
    };
    
    // 渲染函数：每帧绘制 10 个新图形
    const renderFrame = () => {
        const viewResult = document.getElementById('view-result');
        // 只有当结算页面显示时才继续绘制
        if (viewResult && !viewResult.classList.contains('hidden')) {
            
            // 每帧绘制 10 个随机图形（持续叠加）
            for (let i = 0; i < 10; i++) {
                const shapeType = Math.floor(lcg() * 6); // 6 种图形
                const x = lcg() * w;
                const y = lcg() * h;
                const size = 10 + lcg() * 60;
                
                // 随机颜色（HSL 色彩空间，确保柔和）
                const hue = Math.floor(lcg() * 360);
                const sat = 30 + Math.floor(lcg() * 50); // 30%-80%
                const light = 70 + Math.floor(lcg() * 30); // 70%-100%
                const alpha = 0.05 + (lcg() * 0.25); // 0.05-0.30（稍微提高透明度）
                
                const color = `hsla(${hue}, ${sat}%, ${light}%, ${alpha})`;
                ctx.fillStyle = color;
                ctx.strokeStyle = color;
                ctx.lineWidth = 1 + lcg() * 3;
                
                ctx.beginPath();
                
                switch(shapeType) {
                    case 0: // 填充圆
                        ctx.arc(x, y, size / 2, 0, Math.PI * 2);
                        ctx.fill();
                        break;
                    case 1: // 实心矩形
                        ctx.fillRect(x, y, size, size * 0.8);
                        break;
                    case 2: // 描边矩形
                        ctx.strokeRect(x, y, size, size);
                        break;
                    case 3: // 随机字符
                        const char = String.fromCharCode(Math.floor(lcg() * 26) + 65); // A-Z
                        ctx.font = `bold ${Math.floor(size)}px monospace`;
                        ctx.fillText(char, x, y);
                        break;
                    case 4: // 随机线条
                        ctx.moveTo(x, y);
                        ctx.lineTo(x + (lcg() - 0.5) * 150, y + (lcg() - 0.5) * 150);
                        ctx.stroke();
                        break;
                    case 5: // 三角形
                        const side = size;
                        ctx.moveTo(x, y);
                        ctx.lineTo(x + side, y);
                        ctx.lineTo(x + side/2, y - side * 0.8);
                        ctx.closePath();
                        ctx.fill();
                        break;
                }
            }
        }
        
        // 持续请求下一帧，实现动态增长的视觉指纹
        securityAnimId = requestAnimationFrame(renderFrame);
    };
    
    // 停止之前的动画（如果有）
    if (securityAnimId) {
        cancelAnimationFrame(securityAnimId);
    }
    
    // 启动前先清空画布
    ctx.clearRect(0, 0, w, h);
    
    // 启动动画循环
    renderFrame();
    
    console.log('[视觉指纹] 持续动画已启动', {画布尺寸: `${w}x${h}`, 每帧元素数: 10});
}

/**
 * 验证流程（PSRS v2 版本）
 * @param {string} code PSRS 编码字符串
 */
async function runMSSPVerification(code) {
    console.log('[验证] PSRS v2 解码中...', code.substring(0, 50) + '...');
    
    // 1. 弹出口令输入框（教师验证）
    const password = prompt('请输入成绩单验证口令：\n（口令由教师设置，用于防止学生篡改成绩）', '');
    
    if (password === null) {
        // 用户取消
        console.log('[验证] 用户取消输入口令');
        return;
    }
    
    // 2. 调用 PSRS 解码器（传入口令）
    let result;
    try {
        if (typeof PSRSDecoder === 'undefined') {
            throw new Error('PSRSDecoder 未加载，请检查 psrs-codec.js 是否正确引入');
        }
        result = await PSRSDecoder.decode(code, password);
    } catch (err) {
        console.error('[验证] 解码失败:', err);
        if (typeof showAlert === 'function') {
            showAlert('验证失败：' + err.message, '解码错误');
        } else {
            alert('验证失败：' + err.message);
        }
        return;
    }
    
    if (!result.ok) {
        console.error('[验证] 解码错误:', result.error);
        if (typeof showAlert === 'function') {
            showAlert('验证失败：' + result.error, '数据错误');
        } else {
            alert('验证失败：' + result.error);
        }
        return;
    }
    
    // 2. 切换到验证结果视图
    if (typeof switchView === 'function') {
        switchView('verify-result');
    }
    
    // 3. 渲染验证结果
    const data = result.data;
    
    // 保存数据供详情面板使用
    window.lastVerifyData = data;
    
    // 填充头部信息
    const vName = document.getElementById('v-name');
    const vMode = document.getElementById('v-mode');
    const vScore = document.getElementById('v-score');
    const vAccuracy = document.getElementById('v-accuracy');
    const vTime = document.getElementById('v-time');
    const vDate = document.getElementById('v-date');
    
    if (vName) vName.innerText = data.name || '---';
    
    // 显示模式和参与题集（优化多题集布局）
    if (vMode) {
        const modeText = data.modeLabel || '---';
        vMode.innerHTML = `<span>${modeText}</span>`;
        
        if (data.selectedSets && data.selectedSets.length > 0 && typeof questionSets !== 'undefined') {
            const setNames = data.selectedSets.map(setIdx => {
                const set = questionSets[setIdx];
                return set ? (set.set_name || set.name || `题集${setIdx}`) : `题集${setIdx}`;
            });
            
            // 多题集时使用标签样式，单题集直接拼接
            if (setNames.length === 1) {
                vMode.innerHTML += ` <span class="text-slate-400">·</span> <span class="text-slate-500 dark:text-slate-400">${setNames[0]}</span>`;
            } else {
                vMode.innerHTML += '<div class="flex flex-wrap gap-1 mt-1">';
                setNames.forEach(name => {
                    vMode.innerHTML += `<span class="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">${name}</span>`;
                });
                vMode.innerHTML += '</div>';
            }
        }
    }
    
    if (vScore) vScore.innerText = data.earned || '---';
    
    // 计算正确率
    const accuracy = (data.total > 0) 
        ? Math.round((data.earned / data.total) * 100) 
        : 0;
    if (vAccuracy) vAccuracy.innerText = accuracy + '%';
    
    if (vTime) vTime.innerText = formatDuration(data.timeSpent || 0);
    if (vDate) {
        const dateObj = new Date(data.startTimestamp);
        vDate.innerText = dateObj.toLocaleString('zh-CN');
    }
    
    // 4. 重算得分验证完整性
    let recalcScore = 0;
    const errors = [];
    const unanswered = new Set();
    
    data.questions.forEach((q, idx) => {
        const userAns = data.answers[idx];
        
        // 未答题目：记录但跳过得分计算
        if (userAns === undefined || userAns === null) {
            unanswered.add(idx);
            return;
        }
        
        if (q.type === 'short') {
            const score = data.answersScore[idx] || 0;
            recalcScore += score;
            if (score < (typeof getPoints === 'function' ? getPoints('short') : 10)) {
                errors.push({idx, question: q, userAns, isCorrect: false});
            }
        } else {
            const isCorrect = (typeof checkCorrect === 'function')
                ? checkCorrect(q, userAns)
                : false;
            
            // 调试日志
            if (idx < 3) {
                console.log(`[验证] 题目 ${idx}:`, {
                    type: q.type,
                    userAns: userAns,
                    correct: q.correct || q.answer,
                    isCorrect: isCorrect
                });
            }
            
            if (isCorrect) {
                recalcScore += (typeof getPoints === 'function')
                    ? getPoints(q.type)
                    : (q.type === 'multiple' ? 3 : 1);
            } else {
                errors.push({idx, question: q, userAns, isCorrect: false});
            }
        }
    });
    
    // 5. 篡改检测
    const tamperWarn = document.getElementById('v-tamper-warn');
    if (tamperWarn) {
        if (Math.abs(recalcScore - data.earned) > 0.5) {
            tamperWarn.classList.remove('hidden');
            console.warn('[验证] 得分不匹配，可能被篡改', {
                编码得分: data.earned,
                重算得分: recalcScore
            });
        } else {
            tamperWarn.classList.add('hidden');
        }
    }
    
    // 6. 渲染题目列表
    const stats = {
        total: data.questions.length,
        correct: data.questions.length - errors.length - unanswered.size,
        wrong: errors.length,
        unanswered: unanswered.size,
        score: data.earned,
        accuracy: accuracy
    };
    
    renderVerifyResults(data.questions, errors, unanswered, stats);
    
    console.log('[验证] 验证完成', {
        总题数: data.questions.length,
        错题数: errors.length,
        得分: `${data.earned}/${data.total}`,
        正确率: accuracy + '%'
    });
}

// 全局变量：保存验证数据供详情面板使用
let verifyQuestionsData = null;
let verifyAnswersData = null;

/**
 * 渲染验证结果统计与题目列表
 * @param {Array} allQuestions 所有题目
 * @param {Array} errors 错题列表
 * @param {Set} unanswered 未答题目索引集合
 * @param {Object} stats 统计信息
 */
function renderVerifyResults(allQuestions, errors, unanswered, stats) {
    // 兼容旧版调用（无 unanswered 参数）
    if (unanswered instanceof Object && !('size' in unanswered)) {
        stats = unanswered;
        unanswered = new Set();
    }
    
    // 保存到全局供详情面板使用
    verifyQuestionsData = allQuestions;
    verifyAnswersData = window.lastVerifyData ? window.lastVerifyData.answers : {};
    
    console.log('[验证结果] 渲染题目列表', {allQuestions: allQuestions.length, errors: errors.length, unanswered: unanswered.size});
    
    // 更新筛选计数
    const vfCountAll = document.getElementById('vf-count-all');
    const vfCountCorrect = document.getElementById('vf-count-correct');
    const vfCountWrong = document.getElementById('vf-count-wrong');
    
    if (vfCountAll) vfCountAll.innerText = stats.total || 0;
    if (vfCountCorrect) vfCountCorrect.innerText = stats.correct || 0;
    if (vfCountWrong) vfCountWrong.innerText = stats.wrong || 0;
    
    // 渲染题目列表
    const listContainer = document.getElementById('v-question-list');
    const emptyContainer = document.getElementById('verify-list-empty');
    
    if (!listContainer) return;
    
    if (allQuestions.length === 0) {
        if (emptyContainer) emptyContainer.classList.remove('hidden');
        listContainer.innerHTML = '';
        return;
    }
    
    if (emptyContainer) emptyContainer.classList.add('hidden');
    
    // 构建错题映射
    const errorMap = {};
    errors.forEach(err => {
        errorMap[err.idx] = true;
    });
    
    // 生成题目卡片（三态：正确/错误/未答）
    let html = '';
    allQuestions.forEach((q, idx) => {
        const isWrong = errorMap[idx] === true;
        const isUnanswered = unanswered.has(idx);
        
        const statusClass = isUnanswered
            ? 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700'
            : isWrong
                ? 'bg-rose-50 dark:bg-rose-900/20 border-rose-200 dark:border-rose-800'
                : 'bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200 dark:border-emerald-800';
        
        const statusIcon = isUnanswered
            ? '<i data-lucide="minus-circle" class="w-4 h-4 text-slate-400 dark:text-slate-500"></i>'
            : isWrong
                ? '<i data-lucide="x-circle" class="w-4 h-4 text-rose-600 dark:text-rose-400"></i>'
                : '<i data-lucide="check-circle" class="w-4 h-4 text-emerald-600 dark:text-emerald-400"></i>';
        
        const itemStatus = isUnanswered ? 'unanswered' : (isWrong ? 'wrong' : 'correct');
        
        const typeLabel = {
            'single': '单选',
            'judge': '判断',
            'multiple': '多选',
            'short': '简答'
        }[q.type] || q.type;
        
        const questionText = q.question || q.question_text || '(无题目文本)';
        
        html += `
            <div class="verify-question-item p-3 border ${statusClass} rounded-lg cursor-pointer hover:shadow-md transition-all"
                 data-idx="${idx}"
                 data-status="${itemStatus}"
                 onclick="showVerifyDetail(${idx})">
                <div class="flex items-start gap-2">
                    ${statusIcon}
                    <div class="flex-1 min-w-0">
                        <div class="flex items-center gap-2 mb-1">
                            <span class="text-xs font-bold text-slate-500 dark:text-slate-400">第 ${idx + 1} 题</span>
                            <span class="text-xs px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">${typeLabel}</span>
                        </div>
                        <p class="text-sm text-slate-700 dark:text-slate-200 line-clamp-2">${questionText}</p>
                    </div>
                </div>
            </div>
        `;
    });
    
    listContainer.innerHTML = html;
    
    // 重新渲染图标
    if (window.lucide) lucide.createIcons();
    
    // 初始化筛选器
    initVerifyFilter(allQuestions, errors);
}

/**
 * 初始化筛选器
 */
function initVerifyFilter(allQuestions, errors) {
    const filterBtns = document.querySelectorAll('.verify-filter-btn');
    const searchInput = document.getElementById('verify-search');
    
    // 筛选逻辑（直接读取 data-status 属性，无需重建 errorMap）
    const applyFilter = () => {
        const filterType = activeFilter;
        const searchTerm = searchInput ? searchInput.value.toLowerCase() : '';
        
        const items = document.querySelectorAll('.verify-question-item');
        let visibleCount = 0;
        
        items.forEach(item => {
            const idx = parseInt(item.dataset.idx);
            const status = item.dataset.status; // 'correct' | 'wrong' | 'unanswered'
            const questionText = allQuestions[idx] ? (allQuestions[idx].question || allQuestions[idx].question_text || '') : '';
            
            // 筛选条件
            const matchFilter = (
                filterType === 'all' ||
                (filterType === 'correct' && status === 'correct') ||
                (filterType === 'wrong' && status === 'wrong')
            );
            
            const matchSearch = searchTerm === '' || questionText.toLowerCase().includes(searchTerm);
            
            if (matchFilter && matchSearch) {
                item.classList.remove('hidden');
                visibleCount++;
            } else {
                item.classList.add('hidden');
            }
        });
        
        // 显示/隐藏空状态
        const emptyContainer = document.getElementById('verify-list-empty');
        if (emptyContainer) {
            if (visibleCount === 0) {
                emptyContainer.classList.remove('hidden');
            } else {
                emptyContainer.classList.add('hidden');
            }
        }
    };
    
    // 用 dataset 追踪当前激活的筛选器
    let activeFilter = 'all';
    
    // 绑定筛选按钮
    filterBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            activeFilter = btn.dataset.filter || 'all';
            filterBtns.forEach(b => {
                b.classList.remove('bg-indigo-100', 'text-indigo-700', 'dark:text-indigo-300');
                b.classList.add('bg-slate-100', 'text-slate-500', 'dark:text-slate-400');
            });
            btn.classList.remove('bg-slate-100', 'text-slate-500', 'dark:text-slate-400');
            btn.classList.add('bg-indigo-100', 'text-indigo-700', 'dark:text-indigo-300');
            applyFilter();
        });
    });
    
    // 绑定搜索框
    if (searchInput) {
        searchInput.addEventListener('input', applyFilter);
    }
}

/**
 * 显示题目详情（桌面端右侧面板，移动端弹窗）
 * @param {number} idx 题目索引
 */
function showVerifyDetail(idx) {
    if (!verifyQuestionsData || idx >= verifyQuestionsData.length) {
        console.error('[验证详情] 题目索引无效:', idx);
        return;
    }
    
    const question = verifyQuestionsData[idx];
    const userAnswer = verifyAnswersData[idx];
    
    // 移动端：使用弹窗
    if (window.innerWidth < 1024) {
        showVerifyDetailModal(idx, question, userAnswer);
        return;
    }
    
    // 桌面端：显示右侧面板
    const detailPanel = document.getElementById('verify-detail-panel');
    const detailContent = document.getElementById('verify-detail-content');
    
    if (!detailPanel || !detailContent) return;
    
    detailPanel.classList.remove('hidden');
    detailPanel.classList.add('flex');
    
    // 判断答题状态
    const isAnswered = userAnswer !== undefined && userAnswer !== null;
    let isCorrect = false;
    let statusClass = '';
    let statusIcon = '';
    let statusText = '';
    
    if (!isAnswered) {
        statusClass = 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400';
        statusIcon = 'minus-circle';
        statusText = '未答';
    } else if (question.type === 'short') {
        statusClass = 'bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400';
        statusIcon = 'file-text';
        statusText = '简答题';
    } else {
        isCorrect = (typeof checkCorrect === 'function') ? checkCorrect(question, userAnswer) : false;
        if (isCorrect) {
            statusClass = 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400';
            statusIcon = 'check-circle';
            statusText = '正确';
        } else {
            statusClass = 'bg-rose-100 dark:bg-rose-900/30 text-rose-600 dark:text-rose-400';
            statusIcon = 'x-circle';
            statusText = '错误';
        }
    }
    
    // 渲染题目详情
    const typeLabel = {
        'single': '单选题',
        'judge': '判断题',
        'multiple': '多选题',
        'short': '简答题'
    }[question.type] || question.type;
    
    const questionText = question.question || question.question_text || '(无题目文本)';
    
    let optionsHTML = '';
    if (question.type !== 'short' && question.options) {
        optionsHTML = '<div class="mt-4 space-y-2">';
        question.options.forEach((opt, i) => {
            const isUserAnswer = Array.isArray(userAnswer) ? userAnswer.includes(i) : (userAnswer === i);
            const isCorrectAnswer = Array.isArray(question.correct)
                ? question.correct.includes(i)
                : (question.correct === i || question.answer === i);
            
            let optClass = 'p-3 rounded-lg border-2 ';
            if (isUserAnswer && isCorrect) {
                optClass += 'bg-emerald-50 dark:bg-emerald-900/20 border-emerald-500 dark:border-emerald-600';
            } else if (isUserAnswer && !isCorrect) {
                optClass += 'bg-rose-50 dark:bg-rose-900/20 border-rose-500 dark:border-rose-600';
            } else if (isCorrectAnswer) {
                optClass += 'bg-blue-50 dark:bg-blue-900/20 border-blue-500 dark:border-blue-600';
            } else {
                optClass += 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700';
            }
            
            const label = String.fromCharCode(65 + i); // A, B, C, D
            optionsHTML += `
                <div class="${optClass}">
                    <span class="font-bold">${label}.</span> ${opt}
                    ${isUserAnswer ? '<span class="ml-2 text-xs">(你的答案)</span>' : ''}
                    ${isCorrectAnswer && !isCorrect ? '<span class="ml-2 text-xs">(正确答案)</span>' : ''}
                </div>
            `;
        });
        optionsHTML += '</div>';
    }
    
    detailContent.innerHTML = `
        <div class="space-y-4">
            <div class="flex items-start justify-between gap-3">
                <div>
                    <div class="flex items-center gap-2 mb-2">
                        <span class="text-xs px-2 py-1 rounded ${statusClass}">
                            <i data-lucide="${statusIcon}" class="w-3 h-3 inline mr-1"></i>${statusText}
                        </span>
                        <span class="text-xs px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">${typeLabel}</span>
                    </div>
                    <h3 class="text-sm font-bold text-slate-500 dark:text-slate-400">第 ${idx + 1} 题</h3>
                </div>
            </div>
            
            <div class="text-base text-slate-700 dark:text-slate-200 leading-relaxed">
                ${questionText}
            </div>
            
            ${optionsHTML}
            
            ${question.type === 'short' && isAnswered ? `
                <div class="mt-4 p-3 bg-slate-50 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
                    <div class="text-xs text-slate-500 dark:text-slate-400 mb-1">你的回答</div>
                    <div class="text-sm text-slate-700 dark:text-slate-200">${userAnswer || '(无内容)'}</div>
                </div>
            ` : ''}
            
            ${question.explanation ? `
                <div class="mt-4 p-3 bg-amber-50 dark:bg-amber-900/20 rounded-lg border border-amber-200 dark:border-amber-800">
                    <div class="text-xs font-bold text-amber-700 dark:text-amber-400 mb-1">
                        <i data-lucide="lightbulb" class="w-3 h-3 inline mr-1"></i>解析
                    </div>
                    <div class="text-sm text-slate-700 dark:text-slate-200">${question.explanation}</div>
                </div>
            ` : ''}
        </div>
    `;
    
    // 重新渲染图标
    if (window.lucide) lucide.createIcons();
}

/**
 * 移动端弹窗显示题目详情
 * @param {number} idx 题目索引
 * @param {Object} question 题目对象
 * @param {*} userAnswer 用户答案
 */
function showVerifyDetailModal(idx, question, userAnswer) {
    // 判断答题状态
    const isAnswered = userAnswer !== undefined && userAnswer !== null;
    let isCorrect = false;
    let statusClass = '';
    let statusIcon = '';
    let statusText = '';
    
    if (!isAnswered) {
        statusClass = 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400';
        statusIcon = 'minus-circle';
        statusText = '未答';
    } else if (question.type === 'short') {
        statusClass = 'bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400';
        statusIcon = 'file-text';
        statusText = '简答题';
    } else {
        isCorrect = (typeof checkCorrect === 'function') ? checkCorrect(question, userAnswer) : false;
        if (isCorrect) {
            statusClass = 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400';
            statusIcon = 'check-circle';
            statusText = '正确';
        } else {
            statusClass = 'bg-rose-100 dark:bg-rose-900/30 text-rose-600 dark:text-rose-400';
            statusIcon = 'x-circle';
            statusText = '错误';
        }
    }
    
    const typeLabel = {
        'single': '单选题',
        'judge': '判断题',
        'multiple': '多选题',
        'short': '简答题'
    }[question.type] || question.type;
    
    const questionText = question.question || question.question_text || '(无题目文本)';
    
    let optionsHTML = '';
    if (question.type !== 'short' && question.options) {
        optionsHTML = '<div class="mt-4 space-y-2">';
        question.options.forEach((opt, i) => {
            const isUserAnswer = Array.isArray(userAnswer) ? userAnswer.includes(i) : (userAnswer === i);
            const isCorrectAnswer = Array.isArray(question.correct)
                ? question.correct.includes(i)
                : (question.correct === i || question.answer === i);
            
            let optClass = 'p-3 rounded-lg border-2 ';
            if (isUserAnswer && isCorrect) {
                optClass += 'bg-emerald-50 dark:bg-emerald-900/20 border-emerald-500 dark:border-emerald-600';
            } else if (isUserAnswer && !isCorrect) {
                optClass += 'bg-rose-50 dark:bg-rose-900/20 border-rose-500 dark:border-rose-600';
            } else if (isCorrectAnswer) {
                optClass += 'bg-blue-50 dark:bg-blue-900/20 border-blue-500 dark:border-blue-600';
            } else {
                optClass += 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700';
            }
            
            const label = String.fromCharCode(65 + i);
            optionsHTML += `
                <div class="${optClass}">
                    <span class="font-bold">${label}.</span> ${opt}
                    ${isUserAnswer ? '<span class="ml-2 text-xs">(你的答案)</span>' : ''}
                    ${isCorrectAnswer && !isCorrect ? '<span class="ml-2 text-xs">(正确答案)</span>' : ''}
                </div>
            `;
        });
        optionsHTML += '</div>';
    }
    
    const modalHTML = `
        <div id="verify-detail-modal" class="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-sm" onclick="if(event.target===this) this.remove()">
            <div class="w-full max-w-lg bg-white dark:bg-slate-900 rounded-t-2xl shadow-2xl max-h-[85vh] flex flex-col animate-slide-up">
                <div class="shrink-0 p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <div class="flex items-center gap-2">
                        <span class="text-xs px-2 py-1 rounded ${statusClass}">
                            <i data-lucide="${statusIcon}" class="w-3 h-3 inline mr-1"></i>${statusText}
                        </span>
                        <span class="text-xs px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">${typeLabel}</span>
                    </div>
                    <button onclick="document.getElementById('verify-detail-modal').remove()" class="w-8 h-8 flex items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors">
                        <i data-lucide="x" class="w-5 h-5"></i>
                    </button>
                </div>
                <div class="flex-1 overflow-y-auto p-4 space-y-4">
                    <div>
                        <h3 class="text-sm font-bold text-slate-500 dark:text-slate-400 mb-2">第 ${idx + 1} 题</h3>
                        <div class="text-base text-slate-700 dark:text-slate-200 leading-relaxed">${questionText}</div>
                    </div>
                    ${optionsHTML}
                    ${question.type === 'short' && isAnswered ? `
                        <div class="p-3 bg-slate-50 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
                            <div class="text-xs text-slate-500 dark:text-slate-400 mb-1">你的回答</div>
                            <div class="text-sm text-slate-700 dark:text-slate-200">${userAnswer || '(无内容)'}</div>
                        </div>
                    ` : ''}
                    ${question.explanation ? `
                        <div class="p-3 bg-amber-50 dark:bg-amber-900/20 rounded-lg border border-amber-200 dark:border-amber-800">
                            <div class="text-xs font-bold text-amber-700 dark:text-amber-400 mb-1">
                                <i data-lucide="lightbulb" class="w-3 h-3 inline mr-1"></i>解析
                            </div>
                            <div class="text-sm text-slate-700 dark:text-slate-200">${question.explanation}</div>
                        </div>
                    ` : ''}
                </div>
            </div>
        </div>
    `;
    
    // 插入弹窗
    document.body.insertAdjacentHTML('beforeend', modalHTML);
    
    // 重新渲染图标
    if (window.lucide) lucide.createIcons();
}

/**
 * 渲染验证题目清单（兼容旧版接口）
 * @param {Array} errors 错题列表
 * @param {number} totalScore 总分
 * @param {Array} selectedSets 选择的题集
 * @param {Array} questionIds 题目ID列表
 * @param {number} modeIdx 模式索引
 */
function renderVerifiedQuestions(errors, totalScore, selectedSets, questionIds, modeIdx) {
    console.log('[验证题目] 兼容接口调用', {errors, totalScore, selectedSets, questionIds, modeIdx});
    // 此函数为兼容旧版，实际渲染已在 renderVerifyResults 中完成
}
