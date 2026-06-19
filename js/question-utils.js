// --- QUESTION UTILITY FUNCTIONS ---
// 题目数据处理工具函数，支持新旧两种数据格式

// HTML转义函数
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// 获取题干文本（兼容新旧格式）
function getQuestionText(question) {
    return question.question || question.question_text || '';
}

// 获取题干图片
function getQuestionImage(question) {
    return question.question_image || '';
}

// 获取选项文本
function getOptionText(option) {
    if (typeof option === 'string') return option;
    return option.text || option.option_text || '';
}

// 获取选项图片
function getOptionImage(option) {
    if (typeof option !== 'object') return '';
    return option.image || option.option_image || '';
}

// 渲染题干HTML（包含文本和图片）
function renderQuestionHTML(question) {
    const text = getQuestionText(question);
    const image = getQuestionImage(question);
    
    let html = `<div class="question-text">${escapeHtml(text)}</div>`;
    
    if (image) {
        html += `
            <img src="${image}" 
                 class="mt-4 max-w-full rounded-lg border border-slate-200 dark:border-slate-700 shadow-sm question-img" 
                 alt="题目图片" 
                 loading="lazy" 
                 onerror="this.style.display='none'" />
        `;
    }
    
    return html;
}

// 渲染选项图片HTML
function renderOptionImageHTML(option) {
    const image = getOptionImage(option);
    if (!image) return '';
    
    return `
        <img src="${image}" 
             class="mt-2 max-w-sm rounded border border-slate-300 dark:border-slate-600 option-img" 
             alt="选项图片"
             loading="lazy"
             onerror="this.style.display='none'" />
    `;
}
