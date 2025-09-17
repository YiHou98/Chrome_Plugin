// 在简历iframe页面中执行的脚本
(function() {
  console.log('iframe脚本开始执行');
  
  // 核心状态管理
  let textOperations = []; // 存储所有文本操作
  let isScrolling = false; // 是否正在滚动
  let textSent = false; // 是否已发送内容
  let currentRequestId = null; // 当前请求ID
  
  // 监听来自父页面的消息
  window.addEventListener('message', function(event) {
    if (event.data && event.data.type === 'setRequestId') {
      currentRequestId = event.data.requestId;
      console.log('收到请求ID:', currentRequestId);
    }
  });
  
  // 监听Canvas绘制操作
  const originalGetContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function() {
    const context = originalGetContext.apply(this, arguments);
    if (context && arguments[0] === '2d') {
      // 拦截fillText方法
      const originalFillText = context.fillText;
      context.fillText = function(text, x, y) {
        if (text && typeof text === 'string') {
          textOperations.push({text, x, y, timestamp: Date.now()});
          // 当文本操作达到一定数量时，开始滚动
          if (textOperations.length > 10 && !isScrolling && !textSent) {
            console.log('检测到足够的文本内容，准备开始滚动');
            setTimeout(autoScroll, 1000);
          }
        }
        return originalFillText.apply(this, arguments);
      };
    }
    return context;
  };

  // 自动滚动功能
  async function autoScroll() {
    if (isScrolling) {
      console.log('已经在滚动中，跳过本次滚动请求');
      return;
    }
    
    isScrolling = true;
    console.log('请求父页面执行滚动');
    
    // 记录滚动前的操作数量
    const scrollStartOperationsCount = textOperations.length;
    
    // 发送滚动请求
    window.parent.postMessage({
      type: 'resumeScrollRequest',
      source: 'resume-frame-script',
      requestId: currentRequestId,
      data: { fromIframe: window.location.href }
    }, '*');
    
    // 等待滚动完成
    await new Promise((resolve) => {
      function handleScrollComplete(event) {
        if (event.data?.type === 'resumeScrollComplete' && 
            event.data?.source === 'parent') {
          window.removeEventListener('message', handleScrollComplete);
          resolve();
        }
      }
      window.addEventListener('message', handleScrollComplete);
    });
    
    // 等待新内容渲染
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    // 检查新内容
    const newOperationsCount = textOperations.length - scrollStartOperationsCount;
    console.log('滚动后新增文本操作数量:', newOperationsCount);
    
    isScrolling = false;
    
    // 发送完整内容
    if (!textSent) {
      console.log('准备发送完整文本');
      sendTextToParent();
    }
  }

  // 发送文本到父页面
  function sendTextToParent() {
    if (textSent) {
      return;
    }
    
    // 按y坐标排序并去重
    const sortedOperations = textOperations
      .sort((a, b) => a.y - b.y)
      .filter((op, index, self) => 
        index === self.findIndex(t => t.text === op.text && Math.abs(t.y - op.y) < 5)
      );
    
    // 组织文本
    const organizedText = sortedOperations
      .map(op => op.text)
      .join('\n')
      .replace(/(?<=.)\n(?=.)/g, '')  // 去除单字符之间的换行符，但保留段落之间的换行
      .trim();
    
    if (!organizedText) {
      return;
    }
    
    console.log('准备发送完整内容，长度:', organizedText.length);
    
    // 发送消息
    const message = {
      type: 'resumeTextExtracted',
      source: 'resume-frame-script',
      requestId: currentRequestId,
      data: {
        text: organizedText,
        timestamp: new Date().toISOString(),
        textLength: organizedText.length,
        operationsCount: sortedOperations.length,
        fromIframe: window.location.href,
        isComplete: true
      }
    };
    
    // 只发送到父窗口
    try {
      window.parent.postMessage(message, '*');
      console.log('消息已发送到父窗口');
    } catch (e) {
      console.error('发送消息失败:', e);
    }
    
    // 更新状态
    textSent = true;
  }

  // 初始化监听
  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      if (mutation.type === 'childList') {
        const canvas = document.querySelector('canvas');
        if (canvas && !textSent && !isScrolling) {
          console.log('发现Canvas元素');
          observer.disconnect();
          
          // 设置最大等待时间
          setTimeout(() => {
            if (!textSent && textOperations.length > 0) {
              autoScroll();
            }
          }, 5000);
          
          break;
        }
      }
    }
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true
  });

  // 如果页面已加载完成，立即检查
  if (document.readyState === 'complete') {
    const canvas = document.querySelector('canvas');
    if (canvas && !textSent && !isScrolling && textOperations.length > 0) {
      autoScroll();
    }
  }
})(); 