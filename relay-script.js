// 在推荐页面iframe中执行的中继脚本
(function() {
  console.log('中继脚本开始执行，location:', window.location.href);
  
  // 监听来自简历iframe的消息并转发到顶层窗口
  window.addEventListener('message', async function(event) {
    // 检查是否是滚动请求
    if (event.data && 
        event.data.type === 'resumeScrollRequest' && 
        event.data.source === 'resume-frame-script') {
      
      console.log('收到滚动请求');
      
      // 获取可滚动容器
      const scrollContainer = document.querySelector('.resume-detail-wrap');
      if (!scrollContainer) {
        console.error('未找到可滚动容器');
        return;
      }
      
      // 执行滚动
      const maxScrollAttempts = 15;
      let scrollAttempts = 0;
      let lastScrollTop = scrollContainer.scrollTop;
      
      while (scrollAttempts < maxScrollAttempts) {
        console.log(`滚动尝试 ${scrollAttempts + 1}/${maxScrollAttempts}`);
        
        // 计算最大可滚动位置
        const maxScroll = scrollContainer.scrollHeight - scrollContainer.clientHeight;
        console.log('最大可滚动位置:', maxScroll);
        
        // 分步滚动，每次滚动当前位置到目标位置之间的20%
        const currentScroll = scrollContainer.scrollTop;
        const remainingScroll = maxScroll - currentScroll;
        const scrollStep = Math.max(100, Math.floor(remainingScroll * 0.2)); // 至少滚动100px
        
        // 执行滚动
        scrollContainer.scrollTop = Math.min(currentScroll + scrollStep, maxScroll);
        console.log('当前滚动位置:', scrollContainer.scrollTop, '目标位置:', maxScroll);
        
        // 等待内容加载（增加到1秒）
        await new Promise(resolve => setTimeout(resolve, 1000));
        
        // 检查是否已到底部
        const newScrollTop = scrollContainer.scrollTop;
        const isAtBottom = Math.abs(newScrollTop - maxScroll) < 10; // 允许10px的误差
        
        if (isAtBottom || newScrollTop === lastScrollTop) {
          // 再多等待一秒确认
          await new Promise(resolve => setTimeout(resolve, 1000));
          if (scrollContainer.scrollTop === newScrollTop) {
            console.log('确认已到达底部');
            break;
          }
        }
        
        lastScrollTop = newScrollTop;
        scrollAttempts++;
      }
      
      // 最后再等待一秒，确保内容完全加载
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      // 发送滚动完成消息
      const response = {
        type: 'resumeScrollComplete',
        source: 'parent'
      };
      
      // 向所有iframe发送完成消息
      const iframes = document.querySelectorAll('iframe');
      iframes.forEach(iframe => {
        try {
          iframe.contentWindow.postMessage(response, '*');
        } catch (e) {
          console.error('发送滚动完成消息失败:', e);
        }
      });
      
      console.log('滚动完成消息已发送');
    } else {
      // 处理其他消息的原有逻辑
      console.log('中继脚本收到消息:', {
        type: event.data?.type,
        source: event.data?.source,
        origin: event.origin,
        data: event.data?.data ? {
          textLength: event.data.data.textLength,
          fromIframe: event.data.data.fromIframe,
          isComplete: event.data.data.isComplete
        } : null
      });

      // 只转发来自resume-frame-script的消息
      if (event.data && event.data.source === 'resume-frame-script' && event.data.type === 'resumeTextExtracted') {
        console.log('准备转发resume-frame-script的消息');
        
        try {
          // 确保消息包含必要的信息
          if (!event.data.data || !event.data.data.text) {
            console.log('消息中没有文本内容，跳过转发');
            return;
          }

          // 添加中继信息
          const relayedMessage = {
            ...event.data,
            data: {
              ...event.data.data,
              relayedFrom: window.location.href,
              relayTimestamp: new Date().toISOString()
            }
          };
          
          // 先发送到顶层窗口
          window.top.postMessage(relayedMessage, '*');
          console.log('消息已发送到顶层窗口');
          
          // 再发送到父窗口（如果不是顶层窗口）
          if (window.parent !== window.top) {
            window.parent.postMessage(relayedMessage, '*');
            console.log('消息已发送到父窗口');
          }
          
          console.log('消息转发完成，文本长度:', event.data.data.textLength);
          console.log('文本预览:', event.data.data.text.substring(0, 100) + '...');
        } catch (e) {
          console.error('转发消息时出错:', e);
        }
      } else {
        console.log('忽略非resume-frame-script的消息');
      }
    }
  });

  console.log('中继脚本初始化完成');
})(); 