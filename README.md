# saolei

网页版扫雷。纯 HTML/CSS/JavaScript 实现，无任何依赖。

## 运行

直接用浏览器打开 `index.html` 即可，或启动任意静态服务器：

```bash
python -m http.server 8000
# 访问 http://localhost:8000
```

## 功能

- 三档难度：初级 9×9/10雷、中级 16×16/40雷、高级 30×16/99雷
- 首次点击保证安全（首格及其邻居不放雷）
- 左键翻开、右键插旗/问号标记、双击或左右键同按进行和弦展开
- 雷数计数器、计时器、表情按钮重开
- 失败时展示全部雷并标出错插的旗；胜利时自动旗标所有雷

## 结构

```
index.html        页面入口
css/style.css     样式
js/game.js        核心逻辑（纯逻辑层，不依赖 DOM）
js/app.js         UI 层（渲染与事件）
test/game.test.js 逻辑测试
```

## 测试

```bash
node test/game.test.js
```

覆盖构造校验、首翻安全、布雷正确性、洪水填充、插旗循环、和弦、胜负判定，以及 500 局随机对局的状态一致性校验。
