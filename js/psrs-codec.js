// ============================================
// PSRS v2 编解码模块
// ProQuiz Score Report Serial Protocol v2.0
// ============================================
// 核心编码器和解码器，实现极高信息压缩比
// 支持 1300+ 题目规模，随机抽选模式，QR 码友好
// ============================================

// ========== 工具类：BitWriter ==========
/**
 * 位流写入器 - 将数据按位写入字节数组
 */
class BitWriter {
    constructor() {
        this.bytes = [];
        this.currentByte = 0;
        this.bitPos = 0; // 当前字节中的位位置（0-7，从高位到低位）
    }

    /**
     * 写入 n 位数据
     * @param {number} value - 要写入的值
     * @param {number} n - 位数
     */
    writeBits(value, n) {
        for (let i = n - 1; i >= 0; i--) {
            const bit = (value >> i) & 1;
            this.currentByte = (this.currentByte << 1) | bit;
            this.bitPos++;
            
            if (this.bitPos === 8) {
                this.bytes.push(this.currentByte);
                this.currentByte = 0;
                this.bitPos = 0;
            }
        }
    }

    /**
     * 补齐到字节边界
     */
    padToByte() {
        if (this.bitPos > 0) {
            this.currentByte <<= (8 - this.bitPos);
            this.bytes.push(this.currentByte);
            this.currentByte = 0;
            this.bitPos = 0;
        }
    }

    /**
     * 获取字节数组
     * @returns {Uint8Array}
     */
    toUint8Array() {
        this.padToByte();
        return new Uint8Array(this.bytes);
    }
}

// ========== 工具类：BitReader ==========
/**
 * 位流读取器 - 从字节数组中按位读取数据
 */
class BitReader {
    constructor(uint8Array) {
        this.bytes = uint8Array;
        this.bytePos = 0;
        this.bitPos = 0; // 当前字节中的位位置（0-7，从高位到低位）
    }

    /**
     * 读取 n 位数据
     * @param {number} n - 位数
     * @returns {number}
     */
    readBits(n) {
        let value = 0;
        for (let i = 0; i < n; i++) {
            if (this.bytePos >= this.bytes.length) {
                throw new Error('BitReader: 读取超出字节数组边界');
            }
            
            const bit = (this.bytes[this.bytePos] >> (7 - this.bitPos)) & 1;
            value = (value << 1) | bit;
            this.bitPos++;
            
            if (this.bitPos === 8) {
                this.bytePos++;
                this.bitPos = 0;
            }
        }
        return value;
    }

    /**
     * 获取剩余位数
     */
    get bitsLeft() {
        return (this.bytes.length - this.bytePos) * 8 - this.bitPos;
    }
}

// ========== CRC-16/CCITT 校验 ==========
/**
 * 计算 CRC-16/CCITT 校验码
 * @param {Uint8Array} bytes - 字节数组
 * @returns {number} 16 位校验码
 */
function crc16(bytes) {
    let crc = 0xFFFF;
    for (let i = 0; i < bytes.length; i++) {
        crc ^= bytes[i] << 8;
        for (let j = 0; j < 8; j++) {
            if (crc & 0x8000) {
                crc = (crc << 1) ^ 0x1021;
            } else {
                crc = crc << 1;
            }
        }
    }
    return crc & 0xFFFF;
}

// ========== HMAC-SHA256 校验（可选）==========
/**
 * 使用 SubtleCrypto 计算 HMAC-SHA256
 * @param {Uint8Array} data - 数据
 * @param {string} secret - 密钥字符串
 * @returns {Promise<Uint8Array>} HMAC 结果（前 2 字节）
 */
async function hmacSHA256(data, secret) {
    if (!secret || secret.trim() === '') {
        // 无密钥，返回空数组（后续使用 CRC-16）
        return new Uint8Array(0);
    }
    
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
        'raw',
        encoder.encode(secret),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign']
    );
    
    const signature = await crypto.subtle.sign('HMAC', key, data);
    const hashArray = new Uint8Array(signature);
    
    // 返回前 2 字节
    return hashArray.slice(0, 2);
}

// ========== 辅助函数：题目池重建 ==========
/**
 * 根据 selectedSets 重建题目池
 * @param {number[]} selectedSets - 题集索引数组
 * @returns {Array} 题目池
 */
function rebuildQuestionPool(selectedSets) {
    const pool = [];
    
    // 优先使用全局 questionSets（questions.js 中直接定义）
    const sets = (typeof questionSets !== 'undefined') ? questionSets : window.questionSets;
    
    console.log('[rebuildQuestionPool] 输入 selectedSets:', selectedSets);
    console.log('[rebuildQuestionPool] questionSets 是否存在:', !!sets);
    console.log('[rebuildQuestionPool] questionSets 长度:', sets?.length);
    
    if (!sets) {
        console.error('[rebuildQuestionPool] 题库未加载！questionSets 为 undefined');
        return pool;
    }
    
    selectedSets.forEach(setIdx => {
        console.log(`[rebuildQuestionPool] 检查题集 ${setIdx}:`, {
            exists: !!sets[setIdx],
            hasItems: !!sets[setIdx]?.items,
            itemCount: sets[setIdx]?.items?.length
        });
        
        if (sets[setIdx] && sets[setIdx].items) {
            pool.push(...sets[setIdx].items);
            console.log(`[rebuildQuestionPool] 题集 ${setIdx} 添加了 ${sets[setIdx].items.length} 题`);
        } else {
            console.warn(`[rebuildQuestionPool] 题集 ${setIdx} 不存在或无题目！`);
        }
    });
    
    console.log('[rebuildQuestionPool] 最终题目池大小:', pool.length);
    return pool;
}

// ========== PSRS 编码器 ==========
/**
 * PSRS v2 编码器
 */
class PSRSEncoder {
    /**
     * 编码成绩单数据
     * @param {Object} reportData - 成绩单数据
     * @returns {Promise<string>} Base64url 编码字符串
     */
    static async encode(reportData) {
        console.log('[PSRS Encoder] 开始编码...', reportData);
        
        try {
            // 1. 验证必要字段
            if (!reportData.name || !reportData.questions || !reportData.answers) {
                throw new Error('缺少必要字段: name, questions, answers');
            }
            
            // 2. 构建题目池，计算 poolIdx
            let selectedSets = reportData.selectedSets || [];
            
            console.log('[PSRS Encoder] selectedSets 原始值:', reportData.selectedSets, '类型:', typeof reportData.selectedSets);
            console.log('[PSRS Encoder] selectedSets 处理后:', selectedSets, '长度:', selectedSets.length);
            
            // 降级处理：如果 selectedSets 为空，尝试从题目中推断
            if ((!selectedSets || selectedSets.length === 0) && reportData.questions && reportData.questions.length > 0) {
                console.warn('[PSRS Encoder] selectedSets 为空，尝试自动推断题集索引');
                console.log('[PSRS Encoder] 待匹配题目数:', reportData.questions.length);
                console.log('[PSRS Encoder] 第一题示例:', reportData.questions[0]);
                
                const inferredSets = new Set();
                let matchCount = 0;
                
                // 遍历所有题目，在 questionSets 中查找匹配的题集
                reportData.questions.forEach((q, qIdx) => {
                    for (let setIdx = 0; setIdx < window.questionSets.length; setIdx++) {
                        const set = window.questionSets[setIdx];
                        if (set && set.items) {
                            // 更宽松的匹配条件：只匹配 id 和 type
                            const found = set.items.find(item =>
                                item.id === q.id &&
                                item.type === q.type
                            );
                            if (found) {
                                inferredSets.add(setIdx);
                                matchCount++;
                                if (qIdx < 3) {
                                    console.log(`[PSRS Encoder] 题目 ${qIdx} 匹配成功: 题集 ${setIdx}, id=${q.id}`);
                                }
                                break; // 找到后跳出
                            }
                        }
                    }
                });
                
                selectedSets = Array.from(inferredSets).sort((a, b) => a - b);
                console.log('[PSRS Encoder] 推断出的题集索引:', selectedSets);
                console.log('[PSRS Encoder] 成功匹配题目数:', matchCount, '/', reportData.questions.length);
                
                if (selectedSets.length === 0) {
                    console.error('[PSRS Encoder] 推断失败！第一题详情:', reportData.questions[0]);
                    console.error('[PSRS Encoder] questionSets 是否存在:', typeof window.questionSets, window.questionSets?.length);
                    throw new Error('无法推断题集索引，请确保题目来自已知题集');
                }
            }
            
            const pool = rebuildQuestionPool(selectedSets);
            if (pool.length === 0) {
                throw new Error('题目池为空，请检查 selectedSets 或题目来源');
            }
            
            const poolIndices = [];
            reportData.questions.forEach(q => {
                const idx = pool.findIndex(pq => 
                    pq.id === q.id && 
                    pq.type === q.type &&
                    (pq.question || pq.question_text) === (q.question || q.question_text)
                );
                if (idx === -1) {
                    throw new Error(`无法在题目池中找到题目 ID=${q.id}`);
                }
                poolIndices.push(idx);
            });
            
            // 3. 排序 poolIndices 并计算 delta
            const sortedIndices = [...poolIndices].sort((a, b) => a - b);
            
            // 创建排序映射：从 poolIdx 到原始题目索引
            const poolIdxToOriginalIdx = {};
            poolIndices.forEach((poolIdx, origIdx) => {
                poolIdxToOriginalIdx[poolIdx] = origIdx;
            });
            
            // 4. 初始化 BitWriter
            const writer = new BitWriter();
            
            // 5. 写入 Magic 和 Version（固定头，不计入位流）
            const magic = [0x50, 0x53, 0x52]; // "PSR"
            const version = 0x04; // PSRS v4: 答案序列全面 RLE 压缩
            
            // 6. 写入位流数据
            // mode_index (4 bits)
            const modeIdx = (typeof MSSP_MODE_INDEX !== 'undefined' && reportData.mode) 
                ? (MSSP_MODE_INDEX[reportData.mode] || 0) 
                : 0;
            writer.writeBits(modeIdx, 4);
            
            // n_sets (6 bits, 支持 1-63)
            const nSets = (reportData.selectedSets || []).length;
            if (nSets > 63) {
                throw new Error('题集数量超过 63 个上限');
            }
            writer.writeBits(nSets, 6);
            
            // set_indices (8 bits × n_sets)
            (reportData.selectedSets || []).forEach(setIdx => {
                writer.writeBits(setIdx, 8);
            });
            
            // name_byte_len (8 bits)
            const encoder = new TextEncoder();
            const nameBytes = encoder.encode(reportData.name);
            writer.writeBits(nameBytes.length, 8);
            
            // name_utf8 (8 bits × len)
            nameBytes.forEach(byte => {
                writer.writeBits(byte, 8);
            });
            
            // start_time_offset (使用当前时间，Unix 秒级时间戳 32 bits)
            // 注意：直接使用 Unix 时间戳（秒），支持到 2106 年
            const currentTimestamp = Math.floor(Date.now() / 1000);
            // 32 位无符号整数最大值：4,294,967,295（对应 2106-02-07）
            if (currentTimestamp < 0 || currentTimestamp > 4294967295) {
                console.error('[PSRS Encoder] 时间戳异常:', {
                    now: Date.now(),
                    currentTimestamp: currentTimestamp,
                    date: new Date()
                });
                throw new Error(`时间戳超出 32 位范围: ${currentTimestamp}`);
            }
            writer.writeBits(currentTimestamp, 32);
            console.log('[PSRS Encoder] 使用时间戳:', currentTimestamp, '→', new Date(currentTimestamp * 1000));
            
            // time_spent (16 bits)
            const timeSpent = Math.min(reportData.timeSpent || 0, 65535);
            writer.writeBits(timeSpent, 16);
            
            // earned (14 bits)
            const earned = Math.min(reportData.earned || 0, 16383);
            writer.writeBits(earned, 14);
            
            // total (14 bits)
            const total = Math.min(reportData.total || 0, 16383);
            writer.writeBits(total, 14);
            
            // n_questions (16 bits)
            const nQuestions = reportData.questions.length;
            writer.writeBits(nQuestions, 16);
            
            // first_pool_idx (11 bits)
            if (sortedIndices.length === 0) {
                throw new Error('没有题目可编码');
            }
            writer.writeBits(sortedIndices[0], 11);
            
            // subsequent_pool_idx_deltas (Delta VLQ)
            for (let i = 1; i < sortedIndices.length; i++) {
                const delta = sortedIndices[i] - sortedIndices[i - 1];
                this._writeDeltaVLQ_v3(writer, delta);
            }
            
            // answers 按 sortedIndices 顺序全面 RLE 编码（v4）
            let idx = 0;
            while (idx < sortedIndices.length) {
                const poolIdx = sortedIndices[idx];
                const i = poolIdxToOriginalIdx[poolIdx];
                const question = reportData.questions[i];
                const answer = reportData.answers[i];
                
                const answered = (answer !== undefined && answer !== null &&
                    (question.type !== 'multiple' || (Array.isArray(answer) && answer.length > 0)) &&
                    (question.type !== 'short' || answer !== ''));
                
                if (!answered) {
                    // 未答：查找连续未答长度
                    let runLength = 1;
                    for (let j = idx + 1; j < sortedIndices.length; j++) {
                        const nextPoolIdx = sortedIndices[j];
                        const nextI = poolIdxToOriginalIdx[nextPoolIdx];
                        const nextQ = reportData.questions[nextI];
                        const nextA = reportData.answers[nextI];
                        const nextAnswered = (nextA !== undefined && nextA !== null &&
                            (nextQ.type !== 'multiple' || (Array.isArray(nextA) && nextA.length > 0)) &&
                            (nextQ.type !== 'short' || nextA !== ''));
                        if (!nextAnswered) runLength++;
                        else break;
                    }
                    
                    writer.writeBits(0, 2); // 00 -> 未答片段
                    this._writeDeltaVLQ_v3(writer, runLength);
                    idx += runLength;
                    
                } else if (question.type === 'single' || question.type === 'judge') {
                    // 单选/判断：查找连续相同答案
                    let runLength = 1;
                    for (let j = idx + 1; j < sortedIndices.length; j++) {
                        const nextPoolIdx = sortedIndices[j];
                        const nextI = poolIdxToOriginalIdx[nextPoolIdx];
                        const nextQ = reportData.questions[nextI];
                        const nextA = reportData.answers[nextI];
                        
                        if ((nextQ.type === 'single' || nextQ.type === 'judge') &&
                            nextA !== undefined && nextA !== null && nextA === answer) {
                            runLength++;
                        } else {
                            break;
                        }
                    }
                    
                    if (runLength === 1) {
                        writer.writeBits(1, 2); // 01 -> 单个单选/判断
                        writer.writeBits(answer, 2);
                    } else {
                        writer.writeBits(2, 2); // 10 -> 单选/判断片段
                        writer.writeBits(answer, 2);
                        this._writeDeltaVLQ_v3(writer, runLength);
                    }
                    idx += runLength;
                    
                } else if (question.type === 'multiple') {
                    writer.writeBits(3, 2); // 11 -> 特殊类型（多选/简答）
                    writer.writeBits(0, 1); // 0 -> 多选
                    let bitmask = 0;
                    answer.forEach(optIdx => {
                        if (optIdx >= 0 && optIdx < 4) bitmask |= (1 << optIdx);
                    });
                    writer.writeBits(bitmask, 4);
                    idx++;
                    
                } else if (question.type === 'short') {
                    writer.writeBits(3, 2); // 11 -> 特殊类型
                    writer.writeBits(1, 1); // 1 -> 简答
                    const score = (reportData.answersScore && reportData.answersScore[i] !== undefined)
                        ? reportData.answersScore[i] : 0;
                    const mappedScore = Math.min(Math.round((score / 10) * 15), 15);
                    writer.writeBits(mappedScore, 4);
                    idx++;
                    
                } else {
                    writer.writeBits(1, 2); // 未知类型按单选处理
                    writer.writeBits(0, 2);
                    idx++;
                }
            }
            
            // 7. 补齐到字节边界
            writer.padToByte();
            
            // 8. 计算校验码（CRC-16 或 HMAC）
            const payloadBytes = writer.toUint8Array();
            let checksumBytes;
            
            const secret = (typeof MSSP_INTERNAL_SECRET !== 'undefined') 
                ? MSSP_INTERNAL_SECRET 
                : '';
            
            if (secret && secret.trim() !== '') {
                // 使用 HMAC-SHA256
                checksumBytes = await hmacSHA256(payloadBytes, secret);
                console.log('[PSRS Encoder] 使用 HMAC-SHA256 校验');
            } else {
                // 使用 CRC-16
                const crcValue = crc16(payloadBytes);
                checksumBytes = new Uint8Array([
                    (crcValue >> 8) & 0xFF,
                    crcValue & 0xFF
                ]);
                console.log('[PSRS Encoder] 使用 CRC-16 校验');
            }
            
            // 9. 拼接最终字节数组
            const finalBytes = new Uint8Array(
                magic.length + 1 + payloadBytes.length + checksumBytes.length
            );
            let offset = 0;
            
            finalBytes.set(magic, offset);
            offset += magic.length;
            
            finalBytes[offset] = version;
            offset += 1;
            
            finalBytes.set(payloadBytes, offset);
            offset += payloadBytes.length;
            
            finalBytes.set(checksumBytes, offset);
            
            // 10. Base64url 编码
            const base64url = this._toBase64url(finalBytes);
            
            console.log('[PSRS Encoder] 编码完成:', {
                原始字节: finalBytes.length,
                编码长度: base64url.length,
                题目数: nQuestions,
                poolIndices: poolIndices.slice(0, 5) // 仅显示前 5 个
            });
            
            return base64url;
            
        } catch (err) {
            console.error('[PSRS Encoder] 编码失败:', err);
            throw err;
        }
    }
    
    /**
     * 写入 Delta VLQ 编码 (v3) - 对 delta=1 极致优化
     * @param {BitWriter} writer
     * @param {number} delta
     */
    static _writeDeltaVLQ_v3(writer, delta) {
        if (delta < 1) throw new Error('Delta must be >= 1');
        
        if (delta === 1) {
            writer.writeBits(0, 1); // 1 bit
        } else if (delta <= 17) {
            writer.writeBits(2, 2); // "10"
            writer.writeBits(delta - 2, 4);
        } else if (delta <= 273) {
            writer.writeBits(6, 3); // "110"
            writer.writeBits(delta - 18, 8);
        } else {
            writer.writeBits(7, 3); // "111"
            writer.writeBits(delta - 274, 16);
        }
    }
    
    /**
     * 转换为 Base64url 编码
     * @param {Uint8Array} bytes 
     * @returns {string}
     */
    static _toBase64url(bytes) {
        let binary = '';
        bytes.forEach(byte => {
            binary += String.fromCharCode(byte);
        });
        const base64 = btoa(binary);
        // 转换为 Base64url（替换 +/= 为 -_）
        return base64
            .replace(/\+/g, '-')
            .replace(/\//g, '_')
            .replace(/=/g, '');
    }
}

// ========== PSRS 解码器 ==========
/**
 * PSRS v2 解码器
 */
class PSRSDecoder {
    /**
     * 解码 Base64url 字符串
     * @param {string} encodedString - Base64url 编码字符串
     * @param {string} [userPassword] - 用户输入的验证口令（覆盖本地 secret）
     * @returns {Promise<{ok, data, error}>}
     */
    static async decode(encodedString, userPassword) {
        console.log('[PSRS Decoder] 开始解码...', encodedString.substring(0, 50) + '...');
        
        try {
            // 1. Base64url 解码
            const bytes = this._fromBase64url(encodedString);
            
            // 2. 验证 Magic 和 Version
            if (bytes.length < 4) {
                throw new Error('数据长度不足');
            }
            
            if (bytes[0] !== 0x50 || bytes[1] !== 0x53 || bytes[2] !== 0x52) {
                throw new Error('Magic 不匹配，非 PSRS 格式');
            }
            
            const version = bytes[3];
            if (version < 0x02 || version > 0x04) {
                throw new Error(`版本不支持: ${version}`);
            }
            
            // 3. 提取 payload 和 checksum
            const payloadBytes = bytes.slice(4, bytes.length - 2);
            const checksumBytes = bytes.slice(bytes.length - 2);
            
            // 4. 验证校验码（优先使用用户输入的口令）
            const secret = userPassword !== undefined
                ? userPassword
                : (typeof MSSP_INTERNAL_SECRET !== 'undefined' ? MSSP_INTERNAL_SECRET : '');
            
            let checksumValid = false;
            if (secret && secret.trim() !== '') {
                // HMAC-SHA256 校验
                const expectedChecksum = await hmacSHA256(payloadBytes, secret);
                checksumValid = (
                    expectedChecksum[0] === checksumBytes[0] &&
                    expectedChecksum[1] === checksumBytes[1]
                );
                console.log('[PSRS Decoder] HMAC 校验:', checksumValid ? '通过' : '失败');
            } else {
                // CRC-16 校验（无口令时）
                const crcValue = crc16(payloadBytes);
                const expectedCRC = new Uint8Array([
                    (crcValue >> 8) & 0xFF,
                    crcValue & 0xFF
                ]);
                checksumValid = (
                    expectedCRC[0] === checksumBytes[0] &&
                    expectedCRC[1] === checksumBytes[1]
                );
                console.log('[PSRS Decoder] CRC-16 校验:', checksumValid ? '通过' : '失败');
            }
            
            if (!checksumValid) {
                const errorMsg = secret && secret.trim() !== ''
                    ? 'HMAC 校验失败：口令错误或数据被篡改'
                    : 'CRC-16 校验失败：数据损坏';
                console.error('[PSRS Decoder]', errorMsg);
                throw new Error(errorMsg);
            }
            
            // 5. 解析位流
            const reader = new BitReader(payloadBytes);
            const data = {};
            
            // mode_index (4 bits)
            data.modeIdx = reader.readBits(4);
            data.modeLabel = (typeof MSSP_MODE_NAME !== 'undefined') 
                ? (MSSP_MODE_NAME[data.modeIdx] || '未知模式') 
                : `模式 ${data.modeIdx}`;
            
            // n_sets (6 bits)
            const nSets = reader.readBits(6);
            
            // set_indices
            data.selectedSets = [];
            for (let i = 0; i < nSets; i++) {
                data.selectedSets.push(reader.readBits(8));
            }
            
            // name_byte_len
            const nameLen = reader.readBits(8);
            
            // name_utf8
            const nameBytes = new Uint8Array(nameLen);
            for (let i = 0; i < nameLen; i++) {
                nameBytes[i] = reader.readBits(8);
            }
            const decoder = new TextDecoder();
            data.name = decoder.decode(nameBytes);
            
            // start_time_offset (26 bits)
            const unixTimestamp = reader.readBits(32);
            data.startTimestamp = unixTimestamp * 1000; // 转换为毫秒
            
            // time_spent (16 bits)
            data.timeSpent = reader.readBits(16);
            
            // earned (14 bits)
            data.earned = reader.readBits(14);
            
            // total (14 bits)
            data.total = reader.readBits(14);
            
            // n_questions (16 bits)
            const nQuestions = reader.readBits(16);
            
            // first_pool_idx (11 bits)
            const firstIdx = reader.readBits(11);
            const poolIndices = [firstIdx];
            
            // subsequent_pool_idx_deltas
            for (let i = 1; i < nQuestions; i++) {
                const delta = version === 0x02
                    ? this._readDeltaVLQ_v2(reader)
                    : this._readDeltaVLQ_v3(reader);
                poolIndices.push(poolIndices[i - 1] + delta);
            }
            
            data.poolIndices = poolIndices;
            
            // 6. 重建题目池
            const pool = rebuildQuestionPool(data.selectedSets);
            if (pool.length === 0) {
                throw new Error('题目池为空，无法还原题目');
            }
            
            // 7. 还原题目数组
            data.questions = poolIndices.map(idx => {
                if (idx >= pool.length) {
                    throw new Error(`poolIdx ${idx} 超出题目池范围 (size=${pool.length})`);
                }
                return pool[idx];
            });
            
            // 8. 解析答案
            data.answers = {};
            data.answersScore = {};
            
            if (version === 0x02) {
                // v2 解析逻辑
                data.questions.forEach((question, i) => {
                    if (question.type === 'single' || question.type === 'judge') {
                        const answered = reader.readBits(1);
                        const val = reader.readBits(2);
                        data.answers[i] = answered ? val : undefined;
                    } else if (question.type === 'multiple') {
                        const answered = reader.readBits(1);
                        const bitmask = reader.readBits(4);
                        if (answered) {
                            const selected = [];
                            for (let j = 0; j < 4; j++) {
                                if (bitmask & (1 << j)) selected.push(j);
                            }
                            data.answers[i] = selected.sort();
                        } else {
                            data.answers[i] = undefined;
                        }
                    } else if (question.type === 'short') {
                        const answered = reader.readBits(1);
                        const mappedScore = reader.readBits(4);
                        if (answered) {
                            data.answers[i] = '';
                            data.answersScore[i] = Math.round((mappedScore / 14) * 10);
                        } else {
                            data.answers[i] = undefined;
                            data.answersScore[i] = 0;
                        }
                    } else {
                        const answered = reader.readBits(1);
                        const val = reader.readBits(2);
                        data.answers[i] = answered ? val : undefined;
                    }
                });
            } else if (version === 0x03) {
                // v3 解析逻辑 (支持未答 RLE)
                let qIdx = 0;
                while (qIdx < nQuestions) {
                    const question = data.questions[qIdx];
                    
                    const flag = reader.readBits(1);
                    if (flag === 1) {
                        // 已答
                        if (question.type === 'single' || question.type === 'judge') {
                            data.answers[qIdx] = reader.readBits(2);
                        } else if (question.type === 'multiple') {
                            const bitmask = reader.readBits(4);
                            const selected = [];
                            for (let j = 0; j < 4; j++) {
                                if (bitmask & (1 << j)) selected.push(j);
                            }
                            data.answers[qIdx] = selected.sort();
                        } else if (question.type === 'short') {
                            const mappedScore = reader.readBits(4);
                            data.answers[qIdx] = '';
                            data.answersScore[qIdx] = Math.round((mappedScore / 15) * 10);
                        } else {
                            data.answers[qIdx] = reader.readBits(2);
                        }
                        qIdx++;
                    } else {
                        // 未答 (可能是片段)
                        const runFlag = reader.readBits(1);
                        let runLength = 1;
                        if (runFlag === 0) {
                            runLength = 1;
                        } else {
                            runLength = this._readDeltaVLQ_v3(reader) + 1;
                        }
                        
                        for (let k = 0; k < runLength; k++) {
                            if (qIdx >= nQuestions) break;
                            data.answers[qIdx] = undefined;
                            if (data.questions[qIdx].type === 'short') {
                                data.answersScore[qIdx] = 0;
                            }
                            qIdx++;
                        }
                    }
                }
            } else if (version === 0x04) {
                // v4 解析逻辑 (全面 RLE)
                let qIdx = 0;
                while (qIdx < nQuestions) {
                    const prefix = reader.readBits(2);
                    
                    if (prefix === 0) {
                        // 00 -> 未答片段
                        const runLength = this._readDeltaVLQ_v3(reader);
                        for (let k = 0; k < runLength; k++) {
                            if (qIdx >= nQuestions) break;
                            data.answers[qIdx] = undefined;
                            if (data.questions[qIdx].type === 'short') {
                                data.answersScore[qIdx] = 0;
                            }
                            qIdx++;
                        }
                    } else if (prefix === 1) {
                        // 01 -> 单个单选/判断
                        const answer = reader.readBits(2);
                        data.answers[qIdx] = answer;
                        qIdx++;
                    } else if (prefix === 2) {
                        // 10 -> 单选/判断片段
                        const answer = reader.readBits(2);
                        const runLength = this._readDeltaVLQ_v3(reader);
                        for (let k = 0; k < runLength; k++) {
                            if (qIdx >= nQuestions) break;
                            data.answers[qIdx] = answer;
                            qIdx++;
                        }
                    } else {
                        // 11 -> 特殊类型（多选/简答）
                        const typeFlag = reader.readBits(1);
                        if (typeFlag === 0) {
                            // 多选
                            const bitmask = reader.readBits(4);
                            const selected = [];
                            for (let j = 0; j < 4; j++) {
                                if (bitmask & (1 << j)) selected.push(j);
                            }
                            data.answers[qIdx] = selected.sort();
                        } else {
                            // 简答
                            const mappedScore = reader.readBits(4);
                            data.answers[qIdx] = '';
                            data.answersScore[qIdx] = Math.round((mappedScore / 15) * 10);
                        }
                        qIdx++;
                    }
                }
            }
            
            console.log('[PSRS Decoder] 解码完成:', {
                姓名: data.name,
                得分: `${data.earned}/${data.total}`,
                题目数: nQuestions,
                模式: data.modeLabel
            });
            
            return {
                ok: true,
                data: data,
                error: null
            };
            
        } catch (err) {
            console.error('[PSRS Decoder] 解码失败:', err);
            return {
                ok: false,
                data: null,
                error: err.message
            };
        }
    }
    
    /**
     * 读取 Delta VLQ 编码 (v2)
     * @param {BitReader} reader
     * @returns {number}
     */
    static _readDeltaVLQ_v2(reader) {
        const prefix1 = reader.readBits(1);
        if (prefix1 === 0) {
            return reader.readBits(4);
        }
        const prefix2 = reader.readBits(1);
        if (prefix2 === 0) {
            return 16 + reader.readBits(8);
        }
        const prefix3 = reader.readBits(1);
        if (prefix3 === 0) {
            return 272 + reader.readBits(12);
        } else {
            return 4368 + reader.readBits(16);
        }
    }

    /**
     * 读取 Delta VLQ 编码 (v3)
     * @param {BitReader} reader
     * @returns {number}
     */
    static _readDeltaVLQ_v3(reader) {
        if (reader.readBits(1) === 0) return 1;
        if (reader.readBits(1) === 0) return 2 + reader.readBits(4);
        if (reader.readBits(1) === 0) return 18 + reader.readBits(8);
        return 274 + reader.readBits(16);
    }
    
    /**
     * 从 Base64url 解码
     * @param {string} str 
     * @returns {Uint8Array}
     */
    static _fromBase64url(str) {
        // 还原标准 Base64
        let base64 = str
            .replace(/-/g, '+')
            .replace(/_/g, '/');
        
        // 补齐 padding
        while (base64.length % 4 !== 0) {
            base64 += '=';
        }
        
        const binary = atob(base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
            bytes[i] = binary.charCodeAt(i);
        }
        return bytes;
    }
}

// ========== 暴露到全局 ==========
window.PSRSEncoder = PSRSEncoder;
window.PSRSDecoder = PSRSDecoder;

console.log('[PSRS Codec] 模块加载完成 - v2.0');
