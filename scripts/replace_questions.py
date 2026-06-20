import re

# 读取原始questions.js
print("1. 读取 questions.js...")
with open('questions.js', 'r', encoding='utf-8') as f:
    original_content = f.read()

# 找到新题集的起始位置
pattern = r',\s*\{\s*"set_name":\s*"网络安全管理员四级理论练习'
match = re.search(pattern, original_content)

if not match:
    print("错误：未找到新题集的起始位置")
    exit(1)

start_pos = match.start()
print(f"2. 找到新题集起始位置: {start_pos}")

# 保留旧内容的前半部分（到新题集之前）
before_content = original_content[:start_pos]
print(f"3. 保留的旧内容长度: {len(before_content)} 字符")

# 读取修复后的新题集
print("4. 读取 converted_questions_fixed.txt...")
with open('converted_questions_fixed.txt', 'r', encoding='utf-8') as f:
    fixed_content = f.read()

# 组合：旧内容 + 修复后的新题集 + 结束符
new_questions_js = before_content + fixed_content + '\n];'

# 备份原文件
print("5. 备份原文件到 questions.js.backup...")
with open('questions.js.backup', 'w', encoding='utf-8') as f:
    f.write(original_content)

# 写入新文件
print("6. 写入修复后的 questions.js...")
with open('questions.js', 'w', encoding='utf-8') as f:
    f.write(new_questions_js)

print(f"\n✓ 完成！")
print(f"  原文件长度: {len(original_content)} 字符")
print(f"  新文件长度: {len(new_questions_js)} 字符")
print(f"  已创建备份: questions.js.backup")
