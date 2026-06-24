// ============================================
// MSSP 模块 - 已禁用，等待重构
// ============================================
// 此文件保留UI渲染框架和数据结构定义
// 编码解码逻辑已移除，需要重新实现
//
// 移除日期: 2026-06-24
// 原因: 简化系统，移除二维码依赖，便于未来重构
//
// 参考文档:
// - MSSP_压缩优化方案.md
// - MSSP_Phase1_实施总结.md
// - MSSP_Phase2_霍夫曼编码总结.md
// - MSSP_Phase3_实施指南.md
// ============================================

/**
 * 数据结构定义（保留用于未来重构）
 */
const MSSP_DATA_STRUCTURE = {
    // 成绩单数据格式
    reportData: {
        name: String,           // 学生姓名
        score: Number,          // 得分
        duration: Number,       // 用时（秒）
        startTime: Date,        // 开始时间
        answers: Object,        // 答案对象 {questionId: answer}
        mistakes: Array,        // 错题列表
        mode: String,           // 练习模式
        selectedSets: Array,    // 选择的题集
        questionIds: Array      // 题目ID列表
    },
    
    // 验证结果格式
    verifyResult: {
        success: Boolean,
        data: {
            name: String,
            score: Number,
            modeIdx: Number,
            duration: Number,
            startTime: Date,
            errors: Array,      // [{id, optCode}]
            questionIds: Array,
            selectedSets: Array
        }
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
 * 渲染成绩单（占位实现）
 * @param {string} name 学生姓名
 * @param {number} score 得分
 * @param {number} timeSpent 用时（秒）
 */
async function renderMSSPReport(name, score, timeSpent) {
    console.log('[成绩单] 功能待实现', {name, score, timeSpent});
    
    // 显示基础信息
    const reportName = document.getElementById('report-name');
    const reportScore = document.getElementById('report-score');
    const reportMode = document.getElementById('report-mode');
    const reportTime = document.getElementById('report-time');
    const qrContainer = document.getElementById('qrcode-container');
    const fingerprintLabel = document.getElementById('report-fingerprint');
    
    if (reportName) reportName.innerText = name;
    if (reportScore) reportScore.innerText = score;
    if (reportMode) reportMode.innerText = '功能暂不可用';
    
    const now = new Date();
    const pad = (n) => n.toString().padStart(2, '0');
    const timeStr = `${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
    if (reportTime) reportTime.innerText = timeStr;
    
    // 二维码容器显示占位信息
    if (qrContainer) {
        qrContainer.innerHTML = `
            <div class="flex flex-col items-center justify-center h-full text-slate-400">
                <i data-lucide="qr-code" class="w-16 h-16 mb-3 opacity-30"></i>
                <p class="text-sm font-medium">成绩单功能</p>
                <p class="text-xs">正在重构中</p>
            </div>
        `;
        // 重新渲染图标
        if (window.lucide) lucide.createIcons();
    }
    
    if (fingerprintLabel) {
        fingerprintLabel.innerText = '功能暂不可用';
    }
}

/**
 * 验证流程（占位实现）
 * @param {string} code MSSP编码字符串
 */
async function runMSSPVerification(code) {
    console.log('[验证] 功能待实现', code);
    
    // 显示友好提示
    if (typeof showAlert === 'function') {
        showAlert('二维码验证功能正在重构中，暂时不可用。', '功能提示');
    } else {
        alert('二维码验证功能正在重构中，暂时不可用。');
    }
}

/**
 * 渲染验证结果（占位实现）
 * @param {Array} allResults 所有题目结果
 * @param {Object} stats 统计信息
 */
function renderVerifyResults(allResults, stats) {
    console.log('[验证结果] 功能待实现', {allResults, stats});
    
    // 显示基础统计信息（如果UI存在）
    const vScore = document.getElementById('v-score');
    const vAccuracy = document.getElementById('v-accuracy');
    const vfCountAll = document.getElementById('vf-count-all');
    const vfCountCorrect = document.getElementById('vf-count-correct');
    const vfCountWrong = document.getElementById('vf-count-wrong');
    
    if (vScore) vScore.innerText = stats.score || '---';
    if (vAccuracy) vAccuracy.innerText = (stats.accuracy || 0) + '%';
    if (vfCountAll) vfCountAll.innerText = stats.total || 0;
    if (vfCountCorrect) vfCountCorrect.innerText = stats.correct || 0;
    if (vfCountWrong) vfCountWrong.innerText = stats.wrong || 0;
    
    // 显示占位信息
    const listContainer = document.getElementById('v-question-list');
    if (listContainer) {
        listContainer.innerHTML = `
            <div class="p-8 text-center text-slate-400">
                <i data-lucide="construction" class="w-12 h-12 mx-auto mb-3 opacity-30"></i>
                <p class="text-sm">验证功能正在重构中</p>
            </div>
        `;
        if (window.lucide) lucide.createIcons();
    }
}

/**
 * 渲染验证题目清单（占位实现）
 * @param {Array} errors 错题列表
 * @param {number} totalScore 总分
 * @param {Array} selectedSets 选择的题集
 * @param {Array} questionIds 题目ID列表
 * @param {number} modeIdx 模式索引
 */
function renderVerifiedQuestions(errors, totalScore, selectedSets, questionIds, modeIdx) {
    console.log('[验证题目] 功能待实现', {errors, totalScore, selectedSets, questionIds, modeIdx});
    
    // 调用上层渲染函数显示占位信息
    renderVerifyResults([], {
        total: 0,
        correct: 0,
        wrong: errors ? errors.length : 0,
        score: totalScore || 0,
        accuracy: 0
    });
}

// ============================================
// 以下是已移除的代码清单（用于参考）
// ============================================
// - MSSPEncoder 对象及所有编码方法（约231行）
//   * encodeOption()
//   * encodeOptionHuffman()
//   * encodeSelectedSets()
//   * encodeMistakesDelta()
//   * pack()
//
// - MSSPDecoder 对象及所有解码方法（约188行）
//   * decodeOptionHuffman()
//   * decodeDeltaSequence()
//   * unpack()
//
// - 辅助函数
//   * drawVisualFingerprintIncremental() - 视觉指纹绘制
//
// - 完整的验证和渲染逻辑（约500行）
//
// 总计移除代码：约 1000 行
// ============================================
