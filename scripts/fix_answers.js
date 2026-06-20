// scripts/fix_answers.js
// 修复答案转换错误的脚本

const fs = require('fs');
const path = require('path');

// 类型映射
const TYPE_MAP = {
  '单选题': 'single',
  '判断题': 'judge',
  '多选题': 'multiple',
  '简答题': 'short'
};

// 读取新格式数据
function loadNewData() {
  const filePath = path.join(__dirname, '..', 'questions.json');
  const content = fs.readFileSync(filePath, 'utf8');
  return JSON.parse(content);
}

// 修复后的答案转换函数
function convertAnswerCorrectly(correctAnswer, options, type) {
  if (type === 'judge') {
    // 判断题
    return correctAnswer === '正确' ? 0 : 1;
  }
  
  // 单选/多选题：通过option_label匹配
  // 首先尝试直接匹配有label的选项
  let index = options.findIndex(
    opt => opt.option_label && opt.option_label.trim() === correctAnswer.trim()
  );
  
  if (index >= 0) {
    return index;
  }
  
  // 如果没找到，可能是label为空的情况
  // 通过标签推断：A=0, B=1, C=2, D=3
  const labelToIndex = { 'A': 0, 'B': 1, 'C': 2, 'D': 3 };
  if (correctAnswer in labelToIndex) {
    const expectedIndex = labelToIndex[correctAnswer];
    if (expectedIndex < options.length) {
      return expectedIndex;
    }
  }
  
  // 备用方案：如果correctAnswer是"正确"/"错误"，按判断题处理
  if (correctAnswer === '正确') return 0;
  if (correctAnswer === '错误') return 1;
  
  // 最后备用：返回0
  console.warn(`警告：无法转换答案 "${correctAnswer}"，默认返回0`);
  return 0;
}

// 转换单个题目
function convertQuestion(q, type) {
  const answer = convertAnswerCorrectly(q.correct_answer, q.options, type);
  
  return {
    id: q.global_index || Math.floor(Math.random() * 1000000),
    type: type,
    question: q.question_text,
    question_image: q.question_image || '',
    options: q.options.map(opt => ({
      text: opt.option_text,
      image: opt.option_image || '',
      label: opt.option_label || ''
    })),
    answer: answer,
    analysis: q.analysis || ''
  };
}

// 主转换函数
function convertQuestions(newData) {
  const result = [];
  let totalCorrect = 0;
  let totalQuestions = 0;
  
  // 处理单选题（8组）
  console.log('处理单选题...');
  for (let i = 1; i <= 8; i++) {
    const batchKey = `batch_${i}`;
    const questions = newData.questions['单选题']?.[batchKey];
    
    if (!questions) {
      console.warn(`警告：未找到单选题 ${batchKey}`);
      continue;
    }
    
    const items = questions.map(q => {
      totalQuestions++;
      const converted = convertQuestion(q, 'single');
      
      // 验证答案转换
      const expectedLabel = q.correct_answer;
      const actualIndex = converted.answer;
      const actualLabel = converted.options[actualIndex]?.label || '';
      
      if (actualLabel === expectedLabel) {
        totalCorrect++;
      } else {
        console.log(`  [不匹配] ID:${q.question_id}, 期望:${expectedLabel}, 实际索引:${actualIndex}, 实际标签:${actualLabel}`);
      }
      
      return converted;
    });
    
    result.push({
      set_name: `网络安全管理员四级理论练习-单选题${i}`,
      items: items
    });
    
    console.log(`  ✓ batch_${i}: ${questions.length} 题`);
  }
  
  // 处理判断题（8组）
  console.log('处理判断题...');
  for (let i = 1; i <= 8; i++) {
    const batchKey = `batch_${i}`;
    const questions = newData.questions['判断题']?.[batchKey];
    
    if (!questions) {
      console.warn(`警告：未找到判断题 ${batchKey}`);
      continue;
    }
    
    const items = questions.map(q => {
      totalQuestions++;
      const converted = convertQuestion(q, 'judge');
      
      // 验证判断题答案
      const expectedAnswer = q.correct_answer;
      const actualIndex = converted.answer;
      const actualAnswer = actualIndex === 0 ? '正确' : '错误';
      
      if (actualAnswer === expectedAnswer) {
        totalCorrect++;
      } else {
        console.log(`  [不匹配] ID:${q.question_id}, 期望:${expectedAnswer}, 实际:${actualAnswer}`);
      }
      
      return converted;
    });
    
    result.push({
      set_name: `网络安全管理员四级理论练习-判断题${i}`,
      items: items
    });
    
    console.log(`  ✓ batch_${i}: ${questions.length} 题`);
  }
  
  console.log(`\n答案转换验证: ${totalCorrect}/${totalQuestions} 正确 (${((totalCorrect/totalQuestions)*100).toFixed(2)}%)`);
  
  return result;
}

// 生成JavaScript代码
function generateJavaScript(questionSets) {
  const parts = questionSets.map(set => {
    return JSON.stringify(set, null, 2);
  });
  
  return parts.join(',\n');
}

// 主执行
function main() {
  console.log('=== 答案修复脚本 ===\n');
  
  try {
    // 1. 加载数据
    console.log('1. 加载 questions.json...');
    const newData = loadNewData();
    console.log(`   元数据: ${newData.metadata.total_count} 题\n`);
    
    // 2. 转换数据（修复答案）
    console.log('2. 转换数据并修复答案...');
    const converted = convertQuestions(newData);
    console.log(`\n   转换完成: ${converted.length} 个题集\n`);
    
    // 3. 生成代码
    console.log('3. 生成JavaScript代码...');
    const jsCode = generateJavaScript(converted);
    
    // 4. 保存到文件
    const outputPath = path.join(__dirname, '..', 'converted_questions_fixed.txt');
    fs.writeFileSync(outputPath, ',\n' + jsCode, 'utf8');
    console.log(`   已保存到: ${outputPath}\n`);
    
    // 5. 统计
    const totalQuestions = converted.reduce(
      (sum, set) => sum + set.items.length, 0
    );
    console.log(`✓ 总计: ${totalQuestions} 题`);
    console.log(`✓ 题集数: ${converted.length} 个`);
    console.log('\n请用 converted_questions_fixed.txt 中的内容替换 questions.js 中的新题集部分');
    
  } catch (error) {
    console.error('错误:', error.message);
    console.error(error.stack);
    process.exit(1);
  }
}

// 运行
if (require.main === module) {
  main();
}

module.exports = { convertQuestions, convertQuestion, convertAnswerCorrectly };
