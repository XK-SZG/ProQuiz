// 基类接口参考 (仅作文档说明)
var BaseTheme = class {
    constructor(ctx, w, h, isDark, config) {
        this.ctx = ctx; this.w = w; this.h = h; this.isDark = isDark;
        this.overlayOpacity = 0.8; // 默认遮罩浓度
    }
    resize(w, h) { this.w = w; this.h = h; }
    draw() {} // 每一帧调用
    onMouseMove(mouse) {} // {x,y,px,py}
    onThemeChange(isDark) {}
    onIntensityChange(val) {} // 0.0 - 1.0
    destroy() {}
}

// v1.4 背景管理器实例
        var bgManager = null; 
        var securityAnimId = null;

        // --- 2. INIT ---
        window.onload = () => {
            // 1. 基础初始化
            initTheme(); 
            lucide.createIcons();
            initUserName();

            // 2. 初始化动态背景
            // 【重要】这里直接写 bgManager = ...，前面不要加 let/const/var
            // 确保我们修改的是上面定义的全局变量
            if (typeof window.BackgroundManager !== 'undefined') {
                bgManager = new window.BackgroundManager();
                const savedBg = localStorage.getItem('quiz_bg_theme') || 'none';
                
                // 延迟一帧加载主题，确保Canvas已准备好
                requestAnimationFrame(() => {
                    if (bgManager) bgManager.loadTheme(savedBg);
                });
            } else {
                console.error("BackgroundManager class not found. Check core.js");
            }
            
            // 检测是否有扫码验证请求（已禁用：等待重构）
            const urlParams = new URLSearchParams(window.location.search);
            const msspCode = urlParams.get('mssp');
            if (msspCode) {
                // 延迟一点等页面和 Lucide 图标加载完
                // setTimeout(() => runMSSPVerification(msspCode), 800);
                console.warn('[验证] MSSP验证功能已禁用，URL参数将被忽略');
            }

            // 3. 检测新用户
            if (!localStorage.getItem('user_name')) {
                setTimeout(() => {
                    showAlert('欢迎来到 ProQuiz！\n为了记录您的学习历程，请先在左上角设置一个昵称。', '新用户向导');
                    // document.getElementById('nav-username').focus();
                }, 500);
            }
            
            // 4. 加载题目数据 (支持带缓存的动态加载)
            loadQuestionsData().then(() => {
                // 构建全局 questionPool 以兼容旧代码
                window.questionPool = [];
                if (typeof questionSets !== 'undefined') {
                    questionSets.forEach(set => {
                        window.questionPool = window.questionPool.concat(set.items);
                    });
                }
                updateDashboard();
                loadSettingsToUI();
            });
        };

        // --- 动态加载题库并带重试和缓存 ---
        async function loadQuestionsData() {
            // 如果已经被直接引入加载了（例如直接打开本地文件），则跳过
            if (typeof questionSets !== 'undefined') {
                return;
            }

            const FILE_URL = 'questions.js';

            // 【降级兼容】如果是在本地双击 HTML (file:// 协议) 打开，由于浏览器严格的安全策略限制，
            // fetch() 无法直接读取本地文件。同时本地读取速度极快，不需要进度条，直接退回到原生 <script> 加载。
            if (window.location.protocol === 'file:') {
                return new Promise((resolve, reject) => {
                    const script = document.createElement('script');
                    script.src = FILE_URL;
                    script.onload = () => resolve();
                    script.onerror = () => {
                        showAlert('本地加载 questions.js 失败！请检查文件是否放在同一目录下。', '严重错误');
                        reject(new Error('Failed to load questions.js locally'));
                    };
                    document.head.appendChild(script);
                });
            }

            const CACHE_NAME = 'proquiz-questions-cache-v1';

            try {
                // 1. 尝试从缓存中读取
                if ('caches' in window) {
                    const cache = await caches.open(CACHE_NAME);
                    const cachedResponse = await cache.match(FILE_URL);
                    if (cachedResponse) {
                        console.log('从本地缓存加载 questions.js');
                        const scriptContent = await cachedResponse.text();
                        executeScriptContent(scriptContent);
                        return;
                    }
                }
            } catch (e) {
                console.warn('缓存读取失败，将尝试网络加载', e);
            }

            // 2. 显示加载提示进度条
            const progressModal = document.createElement('div');
            progressModal.innerHTML = `
                <div id="loading-overlay" class="fixed inset-0 z-[200] bg-slate-900/90 flex flex-col items-center justify-center p-4">
                    <div class="bg-white dark:bg-slate-800 p-6 rounded-2xl shadow-2xl max-w-sm w-full text-center">
                        <i data-lucide="cloud-download" class="w-10 h-10 text-indigo-500 mx-auto mb-4 animate-bounce"></i>
                        <h3 class="text-lg font-bold text-slate-800 dark:text-slate-100 mb-2">正在下载题库数据...</h3>
                        <p class="text-sm text-slate-500 dark:text-slate-400 mb-4" id="loading-msg">文件较大，请耐心等待 (0%)</p>
                        <div class="w-full bg-slate-200 dark:bg-slate-700 rounded-full h-2 mb-2 overflow-hidden">
                            <div id="loading-bar" class="bg-indigo-600 h-2 rounded-full transition-all duration-300" style="width: 0%"></div>
                        </div>
                        <p class="text-xs text-rose-500 hidden" id="loading-retry-msg"></p>
                    </div>
                </div>
            `;
            document.body.appendChild(progressModal);
            lucide.createIcons();

            // 3. 网络请求及重试逻辑
            let retries = 3;
            let success = false;
            
            while (retries > 0 && !success) {
                try {
                    const response = await fetch(FILE_URL);
                    if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);

                    // 流式读取以显示进度
                    const reader = response.body.getReader();
                    const contentLength = +response.headers.get('Content-Length');
                    let receivedLength = 0;
                    let chunks = [];

                    while(true) {
                        const {done, value} = await reader.read();
                        if (done) break;
                        chunks.push(value);
                        receivedLength += value.length;
                        
                        if (contentLength) {
                            const percent = Math.round((receivedLength / contentLength) * 100);
                            document.getElementById('loading-bar').style.width = percent + '%';
                            document.getElementById('loading-msg').innerText = `已下载 ${percent}%`;
                        } else {
                            document.getElementById('loading-msg').innerText = `正在下载... (${Math.round(receivedLength/1024)} KB)`;
                        }
                    }

                    // 合并 chunks
                    let chunksAll = new Uint8Array(receivedLength);
                    let position = 0;
                    for(let chunk of chunks) {
                        chunksAll.set(chunk, position);
                        position += chunk.length;
                    }
                    const scriptContent = new TextDecoder("utf-8").decode(chunksAll);
                    
                    // 放入缓存
                    if ('caches' in window) {
                        const cache = await caches.open(CACHE_NAME);
                        const resToCache = new Response(scriptContent, {
                            headers: { 'Content-Type': 'application/javascript' }
                        });
                        await cache.put(FILE_URL, resToCache);
                    }

                    // 执行脚本
                    executeScriptContent(scriptContent);
                    success = true;

                } catch (e) {
                    retries--;
                    console.error(`下载失败，剩余重试次数: ${retries}`, e);
                    if (retries > 0) {
                        document.getElementById('loading-retry-msg').innerText = `网络异常，正在进行第 ${4-retries} 次重试...`;
                        document.getElementById('loading-retry-msg').classList.remove('hidden');
                        await new Promise(r => setTimeout(r, 2000)); // 等待 2 秒后重试
                    } else {
                        showAlert('题库下载失败！\n请检查网络连接后刷新页面重试。', '严重错误');
                        document.getElementById('loading-overlay').innerHTML = `
                            <div class="bg-white dark:bg-slate-800 p-6 rounded-2xl shadow-2xl text-center">
                                <i data-lucide="wifi-off" class="w-10 h-10 text-rose-500 mx-auto mb-4"></i>
                                <h3 class="text-lg font-bold text-rose-600 mb-2">加载失败</h3>
                                <p class="text-sm text-slate-500 mb-4">网络不佳或文件不存在，请检查后刷新。</p>
                                <button onclick="location.reload()" class="px-6 py-2 bg-indigo-600 text-white rounded-lg">刷新重试</button>
                            </div>
                        `;
                        lucide.createIcons();
                        throw e; // 阻止后续执行
                    }
                }
            }
            
            // 4. 清理 UI
            if (success && progressModal.parentNode) {
                progressModal.parentNode.removeChild(progressModal);
            }
        }

        function executeScriptContent(content) {
            const script = document.createElement('script');
            script.textContent = content;
            document.head.appendChild(script);
        }

        function initUserName() {
            const name = localStorage.getItem('user_name');
            const btn = document.getElementById('nav-user-btn');
            if (name) {
                btn.innerText = name;
            } else {
                btn.innerText = "点击设置名称";
            }
        }

        function openNameModal() {
            const lastUpdate = parseInt(localStorage.getItem('user_name_ts') || '0');
            const currentName = localStorage.getItem('user_name');
            const timeDiff = Date.now() - lastUpdate;
            const oneDay = 86400000;

            // 如果已经设置过且未满24小时
            if (currentName && timeDiff < oneDay) {
                const hoursLeft = Math.ceil((oneDay - timeDiff) / (1000 * 60 * 60));
                showAlert(`昵称已锁定。\n为了保持记录一致性，您在 ${hoursLeft} 小时内无法修改昵称。`, '无法修改');
                return;
            }

            // 构造输入型弹窗
            const m = document.getElementById('custom-modal');
            document.getElementById('modal-title').innerText = "设置你的昵称";
            // 插入输入框到 msg 区域
            document.getElementById('modal-msg').innerHTML = `
                <p class="mb-4 text-sm">请设置一个昵称用于记录成绩。<br><span class="text-rose-500 font-bold">注意：设置后24小时内不可修改。</span></p>
                <input type="text" id="modal-input-name" class="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg outline-none focus:border-indigo-500 text-center font-bold text-lg" placeholder="输入昵称" value="${currentName || ''}">
            `;
            
            const acts = document.getElementById('modal-actions');
            acts.innerHTML = `
                <button onclick="closeModal()" class="px-6 py-2 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 flex-1">取消</button>
                <button onclick="saveNameFromModal()" class="px-6 py-2 bg-indigo-600 text-white font-bold rounded-lg hover:bg-indigo-700 flex-1">确认</button>
            `;
            m.classList.remove('hidden');
            setTimeout(() => document.getElementById('modal-input-name').focus(), 100);
        }

        function saveNameFromModal() {
            const input = document.getElementById('modal-input-name');
            const val = input.value.trim();
            if (!val) {
                input.classList.add('ring-2', 'ring-rose-500');
                return;
            }
            localStorage.setItem('user_name', val);
            localStorage.setItem('user_name_ts', Date.now().toString());
            document.getElementById('nav-user-btn').innerText = val;
            closeModal();
            showAlert('昵称设置成功！', '系统提示');
        }

        function highlightNameBtn() {
            const container = document.getElementById('nav-user-container');
            container.classList.remove('name-highlight'); // 重置
            void container.offsetWidth; // 触发重绘
            container.classList.add('name-highlight');
        }

        function updateUserName() {
            const input = document.getElementById('nav-username');
            if (input.value.trim()) { localStorage.setItem('user_name', input.value.trim()); localStorage.setItem('user_name_ts', Date.now().toString()); input.disabled = true; showAlert('昵称已保存，24小时内不可修改。'); }
        }

        function switchView(viewId) {
            // 1. 停止计时器等逻辑 (保持原有代码)
            clearInterval(state.timer); 
            stopIntensityLoop();
            state.timerVal = 0;
            document.getElementById('timer-box').classList.add('hidden');

            // 2. 隐藏所有视图
            document.querySelectorAll('.view-section').forEach(el => el.classList.add('hidden'));
            
            // 3. 显示目标视图
            const target = document.getElementById(`view-${viewId}`);
            if (target) target.classList.remove('hidden');

            // 4. 【关键】侧边索引栏显示逻辑
            const sidebar = document.getElementById('scroll-marker-sidebar');
            if (sidebar) {
                // 只有在 quiz 视图且模式包含 2way 时显示
                if (viewId === 'quiz' && state.mode && state.mode.includes('2way')) {
                    sidebar.classList.remove('hidden');
                } else {
                    sidebar.classList.add('hidden');
                }
            }

            // 5. 底部栏和其他逻辑 (保持原有代码)
            const footer = document.getElementById('main-footer');
            if (footer) {
                if (viewId === 'quiz' || viewId === 'verify-result') footer.classList.add('footer-hidden');
                else footer.classList.remove('footer-hidden');
            }

            // 进度条处理
            const progressBar = document.getElementById('global-progress-bar');
            if (progressBar && viewId !== 'quiz') {
                progressBar.style.width = '0%';
            }

            window.scrollTo(0, 0);
            lucide.createIcons();
        }

        
// --- 3. ALGORITHMS (V2) ---
        function calculateFuzzyScore(standard, user) {
            if (!user || !user.trim()) return 0;
            if (!standard) return 100;
            const strStd = standard.toLowerCase().trim();
            const strUser = user.toLowerCase().trim();
            if (strStd.length > 10 && strUser.length / strStd.length < 0.2) return 0; 
            if (strStd.length < 5) return strUser.includes(strStd) || strStd.includes(strUser) ? 100 : 0;
            const getFeatures = (text) => {
                const features = new Set();
                const enWords = text.match(/[a-z0-9]+/g) || [];
                enWords.forEach(w => features.add(w));
                const cnText = text.replace(/[^\u4e00-\u9fa5]/g, '');
                for (let i = 0; i < cnText.length - 1; i++) features.add(cnText.substring(i, i + 2));
                return features;
            };
            const featStd = getFeatures(strStd);
            const featUser = getFeatures(strUser);
            if (featStd.size === 0) return strUser.includes(strStd) ? 100 : 0;
            let hits = 0;
            featStd.forEach(token => { if (featUser.has(token)) hits++; });
            let scoreRatio = hits / featStd.size;
            if (scoreRatio < 0.15) return 0;
            let finalScore = scoreRatio >= 0.9 ? 100 : ((scoreRatio - 0.15) / 0.85) * 100;
            return Math.round(Math.max(0, Math.min(100, finalScore)));
        }

        function shuffleQuestionOptions(q) {
            if (q.type === 'short' || q.type === 'judge' || !q.options) return q;

            // 1. 创建带索引的选项备份
            let indexedOptions = q.options.map((text, index) => ({ text, originalIndex: index }));
            
            // 2. 打乱顺序
            for (let i = indexedOptions.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [indexedOptions[i], indexedOptions[j]] = [indexedOptions[j], indexedOptions[i]];
            }

            // 3. 映射新选项文本
            const newOptions = indexedOptions.map(item => item.text);
            
            // 4. 计算并更新正确答案的新索引
            let newAnswer;
            if (q.type === 'single') {
                newAnswer = indexedOptions.findIndex(item => item.originalIndex === q.answer);
            } else if (q.type === 'multiple') {
                newAnswer = q.answer.map(oldIdx => 
                    indexedOptions.findIndex(item => item.originalIndex === oldIdx)
                ).sort((a, b) => a - b);
            }

            return { ...q, options: newOptions, answer: newAnswer };
        }

        function checkCorrect(q, ans) {
            if (q.type === 'short' || ans === undefined) return false;
            if (q.type === 'single' || q.type === 'judge') return ans === q.answer;
            if (q.type === 'multiple') return JSON.stringify(ans) === JSON.stringify(q.answer.sort());
            return false;
        }
        function formatAnswer(q) {
            if (q.type === 'single') return String.fromCharCode(65+q.answer);
            if (q.type === 'judge') return q.answer === 0 ? '正确' : '错误';
            if (q.type === 'multiple') {
                if (Array.isArray(q.answer)) {
                    return q.answer.map(i=>String.fromCharCode(65+i)).join('');
                }
                return '';
            }
            return q.answer;
        }
        function getPoints(type) { return SCORE_RULES[type] || 0; }
