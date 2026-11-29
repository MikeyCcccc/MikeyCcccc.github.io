"use strict";
// 标记脚本可用：隐藏态只在 .js 下生效，脚本失败时内容默认可见（gate 62）
document.documentElement.classList.add('js');
(function () {
  gsap.registerPlugin(ScrollTrigger);
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // hero swiper — from reference: slide + parallax + autoplay 2s
  new Swiper('.hero-swiper', {
    effect: 'slide', loop: true, parallax: true,
    slidesPerView: 1, speed: 1000,
    autoplay: { delay: 2200 }
  });

  // work experience — FOUNDERS 版式：三张素材随滚动整体上移，叠压到大字上
  // 跳变根因：ScrollTrigger.refresh 会重算 start/end 并把 scrub 动画进度重新映射，
  // 字体/图片延迟加载触发 refresh 时素材会"先出现→突然消失→再逐个出现"。
  // 修复：这里改用原生 scroll 监听直接按 section 的滚动进度计算位移，
  // 完全不依赖 ScrollTrigger，refresh 再也影响不到素材。
  (function () {
    var fxCards = [].slice.call(document.querySelectorAll('.fx-card'));
    var fxSec = document.querySelector('.work-exp');
    if (!fxCards.length || !fxSec) return;
    var fxStage = document.querySelector('.work-exp-stage');
    // 元素相对 sticky 舞台的静态布局坐标：不含 transform，也不随滚动漂移。
    // 第三张素材若用 getBoundingClientRect().top 作基准，舞台解除 sticky 后
    // 该值持续变负，位移被二次放大，素材移出视口后又被推回来（回弹）。
    function topWithinStage(el) {
      var t = 0, cur = el;
      while (cur && cur !== fxStage) { t += cur.offsetTop; cur = cur.offsetParent; }
      return t;
    }
    if (reduceMotion) {
      fxCards.forEach(function (c) {
        var rot = getComputedStyle(c).getPropertyValue('--rot').trim() || '0deg';
        c.style.transform = 'rotate(' + rot + ') translateY(0px)';
      });
      return;
    }

    function progress() {
      var top = fxSec.getBoundingClientRect().top;
      var h = fxSec.offsetHeight - window.innerHeight;
      if (h <= 0) return 0;
      var landscape = window.matchMedia('(orientation:landscape) and (max-height:560px)').matches;
      var portrait = window.matchMedia('(orientation:portrait) and (max-width:860px)').matches;
      // span 只决定各自节奏。竖屏 1.05、横屏 0.55、桌面 0.54。
      // 桌面回到 0.54（快节奏）：素材能依次走到完整位置；lp 封顶后停在完整态，
      // 由 footer 上叠接替离场，避免 span=1.2 时素材走不完三段就被推走。
      var span = portrait ? 1.05 : landscape ? 0.55 : 0.54;
      var p = -top / (h * span);
      return p < 0 ? 0 : p;
    }
    // footer 竖屏改用 CSS 一次性静态负 margin（-75vh）贴住产品经理页尾段：
    // 文档高度恒定 → 滚到底不与 scroll clamp 形成正反馈抖动；
    // footer 底始终是文档末端 → 滚到底正好贴视口底，不留黑色长条。
    // 滚动过程中不再写 footer 的任何样式；纯 CSS 值也不依赖加载时的滚动位置。
    // 桌面：第三张素材顶到「产品经理」行后，footer 才跟着上顶，直到顶到 PCG 行；
    // 追平后「我还曾是 / 腾讯产品经理 / PCG营收小组」三行才与 footer 一起上移。
    // 测距时把上一帧自身的 transform 加回去，避免位移被重复计入造成跳变。
    var deskPull = 0, deskHeadY = 0, wantUp = 0;
    // footer 上顶到 PCG 行的目标距离。只在页面顶部（scrollY=0，三行文字无
    // transform、sticky 舞台未停靠）测一次作为常量；滚动中 fxTail 位于 sticky
    // 舞台 + transform 容器内，任何实时测量都会漂移（1022→255），导致 footer
    // 抖动、末页偶尔整页飞出视口。用干净的初始坐标可彻底消除反馈。
    function measureWantUp(footer, fxTail) {
      if (wantUp > 0) return;
      if (window.scrollY > 4) return;
      var tailDocBottom = fxTail.getBoundingClientRect().bottom + window.scrollY;
      var w = Math.max(0, footer.getBoundingClientRect().top + window.scrollY - tailDocBottom);
      if (w <= 0) return;
      wantUp = w;
    }
    function desktopFlow(footer, fxHead, fxTitle, fxTail, photo) {
      measureWantUp(footer, fxTail);
      var titleBottom = fxTitle.getBoundingClientRect().bottom + deskHeadY;
      var pass = titleBottom - photo.getBoundingClientRect().top;
      // 照片越过标题行后，用它继续上移的距离驱动 footer 追平 PCG 行
      var settle = Math.max(56, window.innerHeight * 0.32);
      var f = pass <= 0 ? 0 : pass >= settle ? 1 : pass / settle;
      // footer 上顶封顶在 wantUp（顶到 PCG 行即停），不再叠加不封顶的 headY；
      // 追平后只让三行文字继续上移离场，footer 稳定停在 PCG 行处。
      var pull = f * wantUp;
      var headY = pass > settle ? pass - settle : 0;
      deskPull = pull;
      deskHeadY = headY;
      // 用负 margin-top 让 footer 真实上移：文档末尾随之缩短，footer 视觉底
      // 始终与文档末端一致，滚到底正好贴视口底，无多余滚动空间/回弹/空白页。
      // 不再用 transform（transform 不改文档高度，是上述问题的根源）。
      footer.style.marginTop = (-pull).toFixed(2) + 'px';
      footer.style.transform = 'none';
      fxHead.style.transform = 'translateY(' + (-headY).toFixed(2) + 'px)';
    }
    function update() {
      var p = progress();
      var secTop = fxSec.getBoundingClientRect().top;
      var landscape = window.matchMedia('(orientation:landscape) and (max-height:560px)').matches;
      var portrait = window.matchMedia('(orientation:portrait) and (max-width:860px)').matches;
      var startRatio = landscape ? 0.10 : portrait ? 0.10 : 0.55;
      var startY = window.innerHeight * startRatio;
      var endRatio = portrait ? -0.35 : -0.08;
      var endY = window.innerHeight * endRatio;
      var desktop = !portrait && !landscape;
      var stagger = desktop ? 0.25 : portrait ? 0.05 : 0;
      var step = desktop ? 0.5 : 1;
      fxCards.forEach(function (c, i) {
        // 错峰出现：第1张走完时第2张 50%（桌面），随后各自继续上移。
        // 桌面到完整位置后封顶停留，让三张都能完整露面，并由 footer 上叠接替离场。
        var d = i * stagger;
        var lp = (p - d) / step;
        if (lp < 0) lp = 0;
        if (desktop && lp > 1) lp = 1;
        var cardStartY = startY;
        var cardEndY = endY;
        if (desktop) {
          if (i === 0) {
            // 桌面初始态：视频按真实元素高度动态计算，第一屏恰好露出约一半；
            // lp=1 时视频完整出现在上方，随后随舞台上移离场。
            // 基准用相对 sticky 舞台的静态坐标（与第三张一致）。旧代码用实时
            // getBoundingClientRect().top：舞台解除 sticky 后该值持续变负，
            // cardEndY 被同步抬升，正好抵消舞台上移，把视频钉在视口同一 y 上，
            // 表现为「三张都到位后视频还单独往下滚」。静态基准让位移与滚动条
            // 严格一一对应，视频随舞台一起离场。
            var baseTop = topWithinStage(c);
            cardStartY = window.innerHeight - c.offsetHeight / 2 - baseTop;
            cardEndY = window.innerHeight * 0.12 - baseTop;
          } else if (i === 1) {
            // 工牌照：视频完整出现时露约一半；再往前滑完整出现。
            cardEndY = -window.innerHeight * 0.22;
          } else if (i === 2) {
            // 个人照：工牌照完整出现时露约一半。基准用相对 sticky 舞台的静态坐标，
            // 不再用实时 getBoundingClientRect().top —— 后者在舞台解除 sticky 后
            // 持续变负，会把已移出视口的素材二次推回（回弹）。
            var photoBaseTop = topWithinStage(c);
            var photoVisualH = c.getBoundingClientRect().height;
            var photoHalfTop = window.innerHeight - photoVisualH / 2;
            cardEndY = 2 * (photoHalfTop - photoBaseTop) - cardStartY;
          }
        }
        var y = cardStartY + (cardEndY - cardStartY) * lp;
        // 桌面：模块尚未完全进入视口时，视频固定在模块左侧中段，不提前跑到模块顶边。
        // 随 secTop 从 1 屏收到 0，平滑过渡到「完全进入时半露」的既有初态。
        if (desktop && i === 0 && secTop > 0) {
          var entry = Math.min(1, secTop / window.innerHeight);
          // 目标：视频相对模块自身停在左侧中段，即视口 y = secTop + 0.5vh。
          // baseTop 已含 secTop，所以这里只减元素自身 offsetTop，避免把 secTop 算两次。
          var midY = window.innerHeight * 0.5 - c.offsetTop;
          y = y + (midY - y) * entry;
        }
        // 桌面：第三个素材完整出现后放慢离场速度，避免一滑就消失。
        if (desktop && i === 2 && lp > 1) {
          var fullY = cardStartY + (cardEndY - cardStartY);
          y = fullY + (y - fullY) * 0.42;
        }
        var rot = getComputedStyle(c).getPropertyValue('--rot').trim() || '0deg';
        c.style.transform = 'rotate(' + rot + ') translateY(' + y.toFixed(2) + 'px)';
      });
      // 竖屏：footer「让我们一起做点什么」随产品经理页进度加速上叠，
      // 顶部最终追到 PCG营收小组那行下方约一行处，消除中间的静止空白。
      if (portrait) {
        // 竖屏 footer 完全交给 CSS 静态负 margin，滚动中不碰它的任何样式。
      } else if (desktop) {
        // footer 完全交给 CSS 静态负 margin（见 style.css 桌面 .footer）。
        // 任何 JS 位移（transform / margin）都会与文档高度形成反馈：
        // 末页内容偶尔飞出视口、拖动条多出一截、继续拖回弹。
        // 这里只驱动三行文字随素材上移离场，不再碰 footer。
        var dHead = document.querySelector('.fx-head');
        if (dHead) {
          var titleBottom = document.querySelector('.fx-title').getBoundingClientRect().bottom + deskHeadY;
          var pass = titleBottom - fxCards[2].getBoundingClientRect().top;
          var settle = Math.max(56, window.innerHeight * 0.32);
          var headY = pass > settle ? pass - settle : 0;
          deskHeadY = headY;
          dHead.style.transform = 'translateY(' + (-headY).toFixed(2) + 'px)';
        }
      } else {
        var f = document.querySelector('.footer');
        var h = document.querySelector('.fx-head');
        if (f) { f.style.removeProperty('transform'); f.style.removeProperty('margin-bottom'); f.style.removeProperty('margin-top'); }
        if (h) h.style.removeProperty('transform');
        deskPull = 0;
        deskHeadY = 0;
        wantUp = 0;
      }
    }
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update, { passive: true });
    update();
  })();

  // hero — 大标题随下滑精确飞到 nav 的 ACTOR·DANCER 上方（brand-name 位置）
  // 关键修复：起止坐标全部用「函数式值」，ScrollTrigger 每次 refresh 都重新测量。
  // 用「h1 相对 hero 的偏移」而非绝对视口坐标 —— 该差值与当前滚动位置无关，
  // 因此用户在字体/图片加载完成前就滚动，也不会算出错误的起点导致动画不触发。
  var heroH1 = document.querySelector('#heroInner h1');
  var fly = null;
  var heroEl = document.querySelector('.hero');
  // 桌面与手机都启用（手机竖屏也要有标题飞入顶栏的特效），仅尊重减弱动效偏好
  if (!reduceMotion && heroH1 && heroEl) {
    fly = document.createElement('div');
    fly.className = 'name-fly';
    fly.textContent = heroH1.textContent;
    document.body.appendChild(fly);
    var brandName = document.querySelector('#brandName');

    // 起点：h1 相对 hero 左上角的位置（滚动无关）
    function flyStartX() { return heroH1.getBoundingClientRect().left - heroEl.getBoundingClientRect().left; }
    function flyStartY() { return heroH1.getBoundingClientRect().top - heroEl.getBoundingClientRect().top; }
    // 终点：brand 在固定 nav 中，位置稳定；按最终盒高中点补偿基线
    function flyScale() {
      var h = parseFloat(getComputedStyle(heroH1).fontSize) || 1;
      var b = parseFloat(getComputedStyle(brandName).fontSize) || 1;
      return b / h;
    }
    function flyEndX() { return brandName.getBoundingClientRect().left; }
    function flyEndY() {
      var br = brandName.getBoundingClientRect();
      var h = parseFloat(getComputedStyle(heroH1).fontSize) || 1;
      var flyLH = parseFloat(getComputedStyle(fly).lineHeight) || h * 0.95;
      var yAdjust = (br.height - flyLH * flyScale()) / 2;
      return br.top + yAdjust;
    }

    gsap.set(heroH1, { opacity: 0 });
    // 给大标题和 ACTOR·DANCER 用相同的滚动区间，确保严格同步：
    // 陈翰霖飞入左上角的同时，ACTOR·DANCER 右移让位。
    // 注意：两个 ScrollTrigger 必须用各自独立的配置对象。共用同一对象会被
    // ScrollTrigger 注入内部引用而冲突，导致 scrub 动画卡在中途（实测卡在 68%）。
    function navTrigger() {
      return { trigger: '.hero', start: 'top top', end: 'bottom 55%',
        scrub: 0.4, invalidateOnRefresh: true };
    }
    gsap.fromTo(fly,
      { x: flyStartX, y: flyStartY, scale: 1, fontSize: function () { return getComputedStyle(heroH1).fontSize; } },
      {
        x: flyEndX, y: flyEndY, scale: flyScale, ease: 'none', immediateRender: true,
        scrollTrigger: navTrigger()
      });
    // ACTOR·DANCER 初始左移到左上角（占 brandName 的位置），随下滑右移回原位让位。
    // 用 offsetLeft 差值（不含 transform，避免测量循环），与标题飞行同步。
    var brandSmall = document.querySelector('.brand small');
    if (brandSmall) {
      gsap.fromTo(brandSmall,
        { x: function () { return brandName.offsetLeft - brandSmall.offsetLeft; } },
        { x: 0, ease: 'none', immediateRender: true, scrollTrigger: navTrigger() });
    }
  }

  if (!reduceMotion) {
    gsap.timeline({
      scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: 0.25 }
    })
      .to('.hero-tags', { opacity: 0, y: '3rem', ease: 'none' }, 0)
      .to('#heroSticky', { rotation: -8, scale: 0.6, ease: 'none' }, 0);
  }

  // nav flip to white after half screen — from reference
  gsap.timeline({
    scrollTrigger: { trigger: 'body', start: () => innerHeight / 2, end: () => innerHeight / 2,
      toggleActions: 'none play none reverse' }
  }).to('#nav', { backgroundColor: '#ffffff', duration: 0.5 });

  // nav 小字"陈翰霖"保持隐藏，由 hero 大标题缩小飞到左上角接管该位置
  gsap.set('#brandName', { opacity: 0 });

  // 视频加载：两级观察器，先把"下载缓冲"和"进入视口播放"分离，避免滚动到才下载导致卡几秒
  // 1) 预加载观察器：距离视口 900px 就开始下载（绝不在首屏触发，作品区离首屏很远）
  // 2) 播放观察器：进入视口才 play，此时视频通常已缓冲好，遮罩擦开即在动
  function markReady(v) {
    v.dataset.ready = '1';
    window.dispatchEvent(new CustomEvent('videoready', { detail: { video: v } }));
  }
  function attachVideoSource(v) {
    if (v.dataset.loaded) return;
    v.dataset.loaded = '1';
    v.addEventListener('error', function onErr() {
      if (v.dataset.fallback) return;
      v.dataset.fallback = '1';
      var local = v.getAttribute('data-local');
      if (local) { v.src = local; v.load(); }
    });
    // 视频下载到可播放帧即置 ready，供 wipe 动画判断
    ['loadeddata', 'canplay'].forEach(function (evt) {
      v.addEventListener(evt, function () { if (!v.dataset.ready) markReady(v); }, { once: true });
    });
    v.src = v.getAttribute('data-src');
    v.load();
  }
  if ('IntersectionObserver' in window) {
    var lazyVideos = [].slice.call(document.querySelectorAll('video[data-src]'));
    // 预加载：距视口 2200px 就开始下载缓冲（境外源站慢，快速滑动也要提前备好）
    var preloadObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) {
          attachVideoSource(e.target);
          preloadObserver.unobserve(e.target);
        }
      });
    }, { rootMargin: '2200px 0px', threshold: 0 });
    // 播放：真正有数据（readyState>=3）才 play，避免无脑 play 卡在第一帧
    function doPlay(v) {
      if (v.dataset.want !== '1') return;   // 可能已滑出视口
      var p = v.play();
      if (p && p.catch) p.catch(function () {});
    }
    function playWhenReady(v) {
      v.dataset.want = '1';
      attachVideoSource(v);
      if (v.readyState >= 3) { doPlay(v); return; }
      // 数据还没到：等首帧就绪再播，而不是让 play() 请求挂起卡住
      v.addEventListener('loadeddata', function () { doPlay(v); }, { once: true });
      v.addEventListener('canplay', function () { doPlay(v); }, { once: true });
    }
    var playObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        var v = e.target;
        if (e.isIntersecting) {
          playWhenReady(v);
        } else {
          v.dataset.want = '0';
          if (v.src) v.pause();
        }
      });
    }, { rootMargin: '120px 0px', threshold: 0.01 });
    lazyVideos.forEach(function (v) {
      preloadObserver.observe(v);   // rotor 片段也提前缓冲，保证轮播切换不卡
      // rotor 内的视频由下方轮播器单独接管，避免默认播放器和轮播同时 play
      if (!v.hasAttribute('data-rotor')) playObserver.observe(v);
    });
    // 作品页视频被 GSAP 初始移到视口下方，观察器要滚到附近才赋 src，
    // 境外源站下载慢导致滑出时仍卡第一帧。首屏加载后主动分批预载，错开带宽争抢：
    // 先预载铺底 showreel，2 秒后再预载四个卡片视频。
    var bgReel = document.querySelector('#showreel');
    if (bgReel && bgReel.hasAttribute('data-src')) { bgReel.preload = 'auto'; attachVideoSource(bgReel); }
    setTimeout(function () {
      [].slice.call(document.querySelectorAll('.role--stack video')).forEach(function (v) {
        if (v.hasAttribute('data-src')) { v.preload = 'auto'; attachVideoSource(v); }
      });
    }, 2000);
  } else {
    // 老浏览器兜底：直接加载全部（rotor 视频由轮播器自行加载）
    [].slice.call(document.querySelectorAll('video[data-src]:not([data-rotor])')).forEach(function (v) {
      v.addEventListener('error', function onErr() {
        if (v.dataset.fallback) return;
        v.dataset.fallback = '1';
        var local = v.getAttribute('data-local');
        if (local) { v.src = local; v.load(); }
      });
      v.src = v.getAttribute('data-src');
      v.load();
      var p = v.play();
      if (p && p.catch) p.catch(function () {});
    });
  }

  // 杂志墙：每格两个片段循环轮播（右上 GIF→视频，左下 视频→视频）
  // 进入视口才开始，离开即暂停并清掉定时器，避免后台偷偷播放。
  [].slice.call(document.querySelectorAll('.reel-rotor[data-rotor]')).forEach(function (rotor) {
    var items = [].slice.call(rotor.querySelectorAll('.reel-item'));
    if (items.length < 2) return;
    // 右上格第一个是短 GIF（约 1.7s）：只让它完整播一次就切，避免视觉上重复三次
    var gifHold = rotor.closest('.gcell--tr') ? 1700 : 3500;
    var idx = 0, timer = null, running = false;

    function armTimer(ms) { clearTimeout(timer); timer = setTimeout(next, ms); }
    function playItem(item) {
      if (item.tagName === 'VIDEO') {
        attachVideoSource(item);
        var started = 0;
        // 片段播完若不足 2.5s 就补足停留，避免短片一闪而过（用户要的约 3s 节奏）
        item.onended = function () {
          clearTimeout(timer);
          timer = setTimeout(next, started ? Math.max(0, 2500 - (Date.now() - started)) : 0);
        };
        var kick = function () {
          if (!running || !item.classList.contains('is-active')) return;
          started = Date.now();
          var p = item.play();
          if (p && p.catch) p.catch(function () {});
        };
        if (item.readyState >= 3) kick();
        else {
          item.addEventListener('loadeddata', kick, { once: true });
          item.addEventListener('canplay', kick, { once: true });
        }
        // 兜底：境外源站首帧可能要数秒，视频尚未就绪时不能切换（否则刚切到就切走，永远播不到）。
        // 只在数据到达(readyState>=2)后才启动 9s 防卡计时；未就绪则 2s 复查一次，最长等 20s。
        var waitForData = 0;
        (function armFallback() {
          clearTimeout(timer);
          if (item.readyState >= 2) { armTimer(9000); return; }
          waitForData += 2000;
          if (waitForData > 20000) { if (running) next(); return; }
          timer = setTimeout(function () { if (running && !item.classList.contains('is-active')) return; armFallback(); }, 2000);
        })();
      } else {
        // GIF 片段定时切换；但下一段是视频时，若它尚未缓冲好就顺延，避免切到黑帧/空帧
        var nextItem = items[(idx + 1) % items.length];
        var goNext = function () {
          if (!running) return;
          if (nextItem.tagName === 'VIDEO' && nextItem.readyState < 2) {
            timer = setTimeout(goNext, 400); // 视频还没首帧，等它（最长由外层兜底接管）
            return;
          }
          next();
        };
        timer = setTimeout(goNext, gifHold);
      }
    }
    function next() {
      if (!running) return;
      clearTimeout(timer); timer = null;
      var cur = items[idx];
      cur.onended = null;
      if (cur.tagName === 'VIDEO') { cur.pause(); try { cur.currentTime = 0; } catch (e) {} }
      cur.classList.remove('is-active');
      idx = (idx + 1) % items.length;
      var nxt = items[idx];
      nxt.classList.add('is-active');
      playItem(nxt);
    }
    function startRotor() {
      if (running) return;
      running = true;
      idx = 0;
      items.forEach(function (it, i) {
        it.classList.toggle('is-active', i === 0);
        if (it.tagName === 'VIDEO' && i !== 0) { it.pause(); try { it.currentTime = 0; } catch (e) {} }
      });
      playItem(items[0]);
    }
    function stopRotor() {
      running = false;
      clearTimeout(timer); timer = null;
      items.forEach(function (it) {
        it.onended = null;
        if (it.tagName === 'VIDEO') it.pause();
      });
    }
    if ('IntersectionObserver' in window) {
      var rotorObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) { if (e.isIntersecting) startRotor(); else stopRotor(); });
      }, { rootMargin: '60px 0px', threshold: 0.05 });
      rotorObserver.observe(rotor);
    } else {
      startRotor();
    }
  });

  // footer portrait — 视差：随滚动照片上移/回退（scrub 双向跟随）
  // 竖屏下整图铺底、人脸固定落在右侧清晰区，禁用视差避免人脸被推走；横屏/桌面保留
  var fportrait = document.querySelector('.footer-portrait img');
  if (fportrait && !(window.innerWidth <= 860 && window.matchMedia('(orientation: portrait)').matches)) {
    gsap.fromTo(fportrait,
      { yPercent: -4 },
      { yPercent: 4, ease: 'none',
        scrollTrigger: { trigger: '.footer', start: 'top bottom', end: 'bottom bottom',
          scrub: 0.6, invalidateOnRefresh: true }
      });
  }

  // theater filmstrip — 初始只露第一张图顶部一小截 + 星星占位，下滑时照片向上划入
  var strip = document.querySelector('.theater-strip');
  var visual = document.querySelector('.theater-visual');
  if (strip && visual) {
    gsap.fromTo(strip,
      // 起点：第一张照片顶部正好落在容器最底边（100%），完全贴底不外露，下滑才升起
      { y: function () { return visual.clientHeight * 1.0; } },
      // 终点：最后一张照片底边正好贴住容器最底边（不留空白条），签名压在其下缘并破到下一页
      { y: function () { return -(strip.scrollHeight - visual.clientHeight); },
        ease: 'none',
        scrollTrigger: { trigger: '.theater', start: 'top top', end: 'bottom bottom',
          scrub: 0.5, invalidateOnRefresh: true }
      });
  }

  // theater star mark — 随着下滑淡出并上移消失（参考原站星形随滚动退场）
  (function () {
    var mark = document.querySelector('.theater-mark');
    var section = document.querySelector('.theater');
    if (!mark || !section) return;
    gsap.fromTo(mark,
      { opacity: 0.9, y: 0, scale: 1 },
      { opacity: 0, y: -40, scale: 0.7, ease: 'none',
        scrollTrigger: { trigger: section, start: 'top top', end: '35% top',
          scrub: 0.5, invalidateOnRefresh: true } });
  })();

  // dance — text flowing around the module border (SVG textPath)
  (function () {
    var stage = document.getElementById('danceStage');
    var svg = document.getElementById('danceOrbit');
    var path = document.getElementById('danceOrbitPath');
    var tp = document.getElementById('danceOrbitText');
    if (!stage || !svg || !path || !tp) return;
    var msg = '专业街舞 13 年。曾任南京大学 Passion 街舞社 Hiphop 队长；曾随队赴美进行街舞交流（同队北大 1 人、人大 1 人、西交 2 人、南大 1 人），腾讯公司全程资助。　✳　';
    var tween = null, ro = null;
    function build() {
      var w = stage.clientWidth, h = stage.clientHeight, pad = 14, r = 6;
      var x = pad, y = pad, W = w - pad * 2, H = h - pad * 2;
      path.setAttribute('d', 'M ' + (x + r) + ' ' + y +
        ' H ' + (x + W - r) + ' Q ' + (x + W) + ' ' + y + ' ' + (x + W) + ' ' + (y + r) +
        ' V ' + (y + H - r) + ' Q ' + (x + W) + ' ' + (y + H) + ' ' + (x + W - r) + ' ' + (y + H) +
        ' H ' + (x + r) + ' Q ' + x + ' ' + (y + H) + ' ' + x + ' ' + (y + H - r) +
        ' V ' + (y + r) + ' Q ' + x + ' ' + y + ' ' + (x + r) + ' ' + y + ' Z');
      svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
      if (tween) tween.kill();
      tp.textContent = msg;
      var one = tp.getComputedTextLength();
      if (!one) return;
      var total = path.getTotalLength();
      var reps = Math.ceil(total / one) + 1;
      tp.textContent = new Array(reps + 1).join(msg);
      gsap.set(tp, { attr: { startOffset: 0 } });
      tween = gsap.to(tp, { attr: { startOffset: -one }, duration: one / 34,
        ease: 'none', repeat: -1 });
    }
    build();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(build);
    if ('ResizeObserver' in window) {
      ro = new ResizeObserver(function () { clearTimeout(ro._t); ro._t = setTimeout(build, 150); });
      ro.observe(stage);
    } else {
      window.addEventListener('resize', function () { clearTimeout(ro); ro = setTimeout(build, 150); });
    }
  })();

  // education magazine photo — rises and tilts into place like reference book cover
  // 不做 opacity 动画：半透明会透出黑底、让照片发灰像蒙了黑罩。始终不透明，只保留位移+旋转。
  gsap.fromTo('#eduPhoto',
    { yPercent: 62, rotation: 16, opacity: 1 },
    { yPercent: -8, rotation: -6, opacity: 1, ease: 'none',
      scrollTrigger: { trigger: '.edu', start: 'top bottom', end: 'bottom top', scrub: 0.75 } });

  // 教育页：三行标题先固定，等左侧 2018 竖排上滑顶到奖学金行下方时，
  // 标题解除固定、与 2018 一起上移离场。竖屏和横屏都要「顶着」，
  // 右侧「优秀毕业生」那一列同时冻结，跟 2018 同步上移，不再自己滑走。
  //
  // 纯函数式（round39 竖屏 / round42 横屏 / round43 右列）：位移只由 scrollY 与静态文档坐标决定。
  // 竖屏标题靠本脚本补偿固定在视口 26%；横屏标题本身是 CSS sticky，固定在 nav 下方。
  // 触发后标题以约 0.55 倍速上移，左右两列补 +0.45 倍位移，保持贴合。
  (function () {
    var head = document.querySelector('.edu-head');
    var repL = document.querySelector('.edu-repeat--left');
    var repR = document.querySelector('.edu-repeat--right');
    var awards = document.querySelector('.edu-awards');
    var edu = document.querySelector('.edu');
    var inner = document.querySelector('.edu-inner');
    if (!head || !repL || !repR || !awards || !edu || !inner) return;
    // 占位块：标题转成 fixed 后替它留在文档流里，避免下方素材突然上跳。
    var holder = document.createElement('div');
    holder.setAttribute('aria-hidden', 'true');
    holder.style.height = '0px';
    holder.style.pointerEvents = 'none';
    head.parentNode.insertBefore(holder, head.nextSibling);

    var headAbs = 0, awardsAbs = 0, repAbs = 0, innerBottomAbs = 0, headH = 0, repRBaseTy = 0, active = false;
    var fixed = false, fixedTop = 0;

    function transformY(el) {
      var t = getComputedStyle(el).transform;
      return t === 'none' ? 0 : new DOMMatrixReadOnly(t).m42;
    }
    function restoreFixed() {
      if (!fixed) return;
      head.style.removeProperty('position');
      head.style.removeProperty('top');
      head.style.removeProperty('left');
      head.style.removeProperty('width');
      head.style.removeProperty('z-index');
      holder.style.height = '0px';
      fixed = false;
    }
    function activateFixed(top, rect) {
      holder.style.height = rect.height + 'px';
      head.style.position = 'fixed';
      head.style.top = top + 'px';
      head.style.left = rect.left + 'px';
      head.style.width = rect.width + 'px';
      head.style.zIndex = '2';
      fixed = true;
      fixedTop = top;
    }

    // 测量前先恢复文档流并清掉 transform，拿到静态坐标。
    // 右列本身有 CSS transform（竖屏 8.5rem / 横屏 3rem），先记下这个基准再加增量。
    function measure() {
      restoreFixed();
      head.style.transform = 'translateY(0px)';
      repL.style.transform = 'translateY(0px)';
      repR.style.removeProperty('transform');
      void head.offsetHeight;
      repRBaseTy = transformY(repR);
      headAbs = head.getBoundingClientRect().top + window.scrollY;
      awardsAbs = awards.getBoundingClientRect().bottom + window.scrollY;
      repAbs = repL.getBoundingClientRect().top + window.scrollY;
      innerBottomAbs = inner.getBoundingClientRect().bottom + window.scrollY;
      headH = head.offsetHeight;
    }

    function update() {
      // 移动端判定要和 CSS 断点一致：横屏手机上 CSS 宽度可能大于 860px，
      // 旧判断把这类横屏当桌面直接跳过，「横屏顶着」就完全不生效。
      var portraitPhone = window.matchMedia('(orientation:portrait) and (max-width:860px)').matches;
      var landscapePhone = window.matchMedia('(orientation:landscape) and (max-height:560px) and (min-width:600px)').matches;
      if (!portraitPhone && !landscapePhone) {
        restoreFixed();
        if (active) {
          head.style.removeProperty('transform');
          repL.style.removeProperty('transform');
          repR.style.removeProperty('transform');
          active = false;
        }
        return;
      }
      active = true;
      var navH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-h')) || 64;
      // 用户要求：竖屏三行标题一开始就固定在页面最上方（导航条下方），
      // 之后由左右两列顶着上移。横屏仍沿用 nav 下方 12vh。
      var wantTop = portraitPhone ? navH + 6
                                  : navH + Math.round(window.innerHeight * 0.12);
      var cs = getComputedStyle(head);
      var cssTop = cs.position === 'sticky' ? (parseFloat(cs.top) || 0) : wantTop;

      var naturalDocTop = headAbs - window.scrollY;
      var stickyEndTop = innerBottomAbs - headH - window.scrollY;

      // 有些手机浏览器（尤其内置/旧版 WebKit）祖先 overflow 会让 CSS sticky 失效，
      // 标题仍跟着文档滚。这里检测：应该固定时若实际 rect.top 仍低于目标点，
      // 就改用 JS fixed 兜底，按当前位置冻结，绝不把它往下推。
      // stickyEndTop 是视口坐标，比较滚动位置时要换成绝对滚动阈值。
      var stickyEndScroll = innerBottomAbs - headH - wantTop;
      var pinStartScroll = headAbs - wantTop;
      if (portraitPhone) {
        // 竖屏不再依赖浏览器 sticky：到达固定点就强制 JS fixed，保证三行标题
        // 从一开始就停在页面最上方，绝不随滚动往下走。fast scroll 跳过固定点时，
        // 用当前位置和 wantTop 的较小值，只会更靠上，不会把标题往下推。
        if (!fixed && window.scrollY >= pinStartScroll && window.scrollY < stickyEndScroll + 50) {
          var rect = head.getBoundingClientRect();
          var untransformedTop = rect.top - transformY(head);
          activateFixed(Math.min(Math.max(untransformedTop, 0), wantTop), rect);
        }
      } else if (!fixed && naturalDocTop < wantTop - 1 && window.scrollY < stickyEndScroll + 50) {
        // 横屏 sticky 若失效同样兜底。
        var rect = head.getBoundingClientRect();
        var untransformedTop = rect.top - transformY(head);
        if (untransformedTop < wantTop - 2) activateFixed(Math.max(untransformedTop, 0), rect);
      }
      if (fixed && window.scrollY <= pinStartScroll) restoreFixed();
      if (fixed && window.scrollY > stickyEndScroll + 200) restoreFixed();

      var baseTop = fixed ? fixedTop : cssTop;
      var naturalTop;
      if (fixed) {
        naturalTop = fixedTop;
      } else {
        naturalTop = Math.max(cssTop, naturalDocTop);
        if (stickyEndTop < naturalTop) naturalTop = stickyEndTop;
      }

      // 2018 顶部顶到「固定态奖学金行底部」时的滚动位置。
      var trigger = repAbs - (baseTop + (awardsAbs - headAbs));
      var targetTop = naturalTop;
      var repY = 0;
      if (window.scrollY > trigger) {
        var d = window.scrollY - trigger;
        // 释放后标题减速上移；左右两列同步减速，间距恒定。
        targetTop = baseTop - d * 0.55;
        repY = d * 0.45;
      }

      // 释放后标题需要负位移才能从固定点往上顶，不能把 headY 夹到 0。
      var headY = targetTop - naturalTop;
      head.style.transform = 'translateY(' + headY.toFixed(2) + 'px)';
      repL.style.transform = 'translateY(' + repY.toFixed(2) + 'px)';
      // 右侧「优秀毕业生」与 2018 同时冻结：保留 CSS 基准位移，叠加同一增量。
      repR.style.transform = 'translateY(' + (repRBaseTy + repY).toFixed(2) + 'px)';
    }

    // 尺寸/字体/图片变化后重测静态坐标；rAF 内执行，等布局稳定。
    var reMeasure = null;
    function scheduleMeasure() {
      if (reMeasure) cancelAnimationFrame(reMeasure);
      reMeasure = requestAnimationFrame(function () { measure(); update(); });
    }
    measure();
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', scheduleMeasure, { passive: true });
    window.addEventListener('orientationchange', scheduleMeasure, { passive: true });
    window.addEventListener('load', scheduleMeasure);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(scheduleMeasure);
    // 后面的 ScrollTrigger / refreshAll 会插入 pin-spacer、改变 .edu 的文档坐标，
    // 首帧测到的静态坐标会过期；refresh 后和延迟兜底都要重测，否则 trigger 过早。
    if (window.ScrollTrigger && ScrollTrigger.addEventListener) {
      ScrollTrigger.addEventListener('refresh', scheduleMeasure);
    }
    if ('ResizeObserver' in window) {
      var eduRO = new ResizeObserver(scheduleMeasure);
      eduRO.observe(edu);
    }
    document.querySelectorAll('.edu img').forEach(function (img) {
      img.addEventListener('load', scheduleMeasure, { once: true });
    });
    setTimeout(scheduleMeasure, 400);
    setTimeout(scheduleMeasure, 1200);
  })();

  // tilt-card parallax like reference book/netflix poster
  gsap.utils.toArray('.dance-card img').forEach(function (img) {
    gsap.fromTo(img, { yPercent: -8 }, {
      scrollTrigger: { trigger: img, start: 'top bottom', end: 'bottom top', scrub: 0.75 },
      yPercent: 8, ease: 'none'
    });
  });

  // magazine wall — 原生滚动判断，避免 ScrollTrigger 测量异常导致渐显过晚。
  // 竖屏：网格顶部距视口底部还有约 30% 视口高时就开始逐个渐显；桌面 / 横屏维持原触发点。
  (function () {
    var grid = document.querySelector('.media-grid');
    var cells = gsap.utils.toArray('.media-grid .gcell--title');
    if (!grid || !cells.length || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    cells.sort(function (a, b) {
      var ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
      return (ra.top - rb.top) || (ra.left - rb.left);
    });
    var shown = false;
    function portraitNow() {
      return window.matchMedia('(orientation:portrait) and (max-width:860px)').matches;
    }
    function triggerAt() {
      // 竖屏杂志墙本身就在首屏下方约 1.15vh，旧阈值 1.3vh 会在页面加载时
      // 就触发渐显，用户根本看不到。改为 0.8vh：网格顶部进入视口约 1/5 时才渐显。
      return window.innerHeight * (portraitNow() ? 0.8 : 1);
    }
    gsap.set(cells, { y: '2rem', opacity: 0 });
    function update() {
      var top = grid.getBoundingClientRect().top;
      var at = triggerAt();
      if (!shown && top <= at) {
        shown = true;
        gsap.to(cells, { y: '0rem', opacity: 1, duration: 0.5, ease: 'power1.out',
          stagger: { amount: 0.5 } });
      } else if (shown && top > at + window.innerHeight * 0.1) {
        shown = false;
        gsap.set(cells, { y: '2rem', opacity: 0 });
      }
    }
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update, { passive: true });
    update();
  })();

  // works — 四张卡片固定在其文档位置（见 CSS .role-grid 长容器），像普通页面一样
  // 随滚动按顺序自然出现/滑出，不再由 GSAP 驱动位移。仅标题保留「下滑上移消失」。
  (function () {
    var sec = document.querySelector('.works');
    var head = document.querySelector('.works-headline');
    if (!sec) return;

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      if (head) gsap.set(head, { y: 0, opacity: 1 });
      return;
    }
    // end 用视口百分比而非默认 end，避免短 duration 被 scrub 重新映射到整个 works 区间。
    // 第一张卡片在 works 滚动约 40vh 后开始进入视口，此时标题已上移消失。
    if (head) {
      // 只向页面顶部位移（不渐隐）：移出 sticky 舞台后被 overflow 裁掉
      gsap.to(head, { y: function () { return -window.innerHeight * 0.75; }, opacity: 1, ease: 'none',
        scrollTrigger: { trigger: sec, start: 'top top', end: '+=120%',
          scrub: 0.6, invalidateOnRefresh: true } });
    }
  })();

  // reveal — staggered fade like reference stagger-fade
  gsap.utils.toArray('.reveal').forEach(function (el) {
    gsap.to(el, {
      scrollTrigger: { trigger: el, start: 'top 90%', toggleActions: 'play none none none' },
      opacity: 1, y: 0, duration: 0.6, ease: 'power2.out'
    });
  });

  // dynamic text fill — from reference index.js T()
  function fitText() {
    document.querySelectorAll('[data-fill]').forEach(function (el) {
      el.style.fontSize = '';
      var parentW = el.parentElement.clientWidth - 4;
      var cur = parseFloat(getComputedStyle(el).fontSize);
      var w = el.scrollWidth;
      if (w > 0) el.style.fontSize = (parentW / w * cur) + 'px';
    });
  }

  // 首屏特效"刚进页面触发不了"的根治：字体、图片、Swiper 都会改变布局，
  // 而 ScrollTrigger 只在初始化时测量一次触发点。任何布局变化后都必须 refresh，
  // 否则 hero 的 start/end 位置是旧值，滚动时动画不触发或位置错乱。
  // 竖屏 footer：让人像底图容器底边精确落在 footer-bottom 顶部的横线上。
  // 写死 rem 会因字体/换行/视口变化而错位（实测有 3.8px 缝隙），改为动态测量。
  function syncFooterPortraitBottom() {
    var portrait = document.querySelector('.footer-portrait');
    var rule = document.querySelector('.footer-bottom');
    var footer = document.querySelector('.footer');
    if (!portrait || !rule || !footer) return;
    var isPortrait = window.innerWidth <= 860 && window.matchMedia('(orientation: portrait)').matches;
    if (!isPortrait) { footer.style.removeProperty('--fpor-bottom'); return; }
    // portrait 是 absolute（相对 footer 定位），其底边距 footer 底边正好等于 --fpor-bottom。
    // 横线到 footer 底边的距离 = footer.bottom - rule.top，把它赋给 --fpor-bottom 即精确对齐。
    // portrait 脱离文档流，改这个值不会反过来影响横线位置，测量稳定。
    var dist = footer.getBoundingClientRect().bottom - rule.getBoundingClientRect().top;
    footer.style.setProperty('--fpor-bottom', Math.max(0, dist).toFixed(2) + 'px');
  }

  // 剧场数字对齐：让"观众人数 / 300,000+"各自左边缘贴"线"左、右边缘贴"场"右（即四字整行宽度）。
  // 两行字数不同，各自独立按目标宽度反算字号（等比缩放字高，不变形）。
  function alignTheaterBig() {
    var copy = document.querySelector('.theater-copy');
    var top = document.querySelector('.theater-top');
    var spans = document.querySelectorAll('.theater-top span');
    var mid = document.querySelector('.theater-mid');
    if (!copy || !mid || spans.length < 4) return;
    // 用 Range 测「墨迹」边缘：letter-spacing 负值会让 scrollWidth 末尾留空白，
    // 导致盒子对齐了但视觉墨迹没到边（用户反馈右边差一截）。改按真实墨迹对齐。
    function inkEdge(el, side) {
      var rg = document.createRange();
      rg.selectNodeContents(el);
      var rects = [].slice.call(rg.getClientRects());
      if (!rects.length) return side === 'right' ? el.getBoundingClientRect().right : el.getBoundingClientRect().left;
      return side === 'right'
        ? Math.max.apply(null, rects.map(function (r) { return r.right; }))
        : Math.min.apply(null, rects.map(function (r) { return r.left; }));
    }
    // 宽横屏（如 932×430）虽 >860，但属于横屏布局，不能被桌面数字对齐覆盖字号。
    var compact = window.innerWidth <= 860 ||
      window.matchMedia('(orientation:landscape) and (max-height:560px) and (min-width:600px)').matches;
    if (compact) {
      mid.style.removeProperty('margin-left');
      mid.style.removeProperty('width');
      [].slice.call(mid.querySelectorAll('.theater-big')).forEach(function (el) { el.style.removeProperty('font-size'); });
      // 竖屏 / 横屏：把四字整行右缘对齐到「300,000+」的墨迹右缘，间隔由 space-between 自动拉开
      var nums = mid.querySelectorAll('.theater-big');
      if (top && nums.length > 1) {
        var numRight = inkEdge(nums[1], 'right');
        var firstLeft = inkEdge(spans[0], 'left');
        var rowW = numRight - firstLeft;
        if (rowW > 0) {
          top.style.width = rowW.toFixed(2) + 'px';
          top.style.justifyContent = 'space-between';
          top.style.gap = '0';
          // 末字带 letter-spacing，墨迹右会比盒子右略短；按实测差值补偿一次
          var delta = numRight - inkEdge(spans[3], 'right');
          if (Math.abs(delta) > 0.5) top.style.width = (rowW + delta).toFixed(2) + 'px';
        }
      } else if (top) {
        top.style.removeProperty('width');
        top.style.removeProperty('justify-content');
        top.style.removeProperty('gap');
      }
      return;
    }
    if (top) {
      top.style.removeProperty('width');
      top.style.removeProperty('justify-content');
      top.style.removeProperty('gap');
    }
    var xianInkL = inkEdge(spans[0], 'left');   // 线 墨迹左
    var changInkR = inkEdge(spans[3], 'right'); // 场 墨迹右
    var copyL = copy.getBoundingClientRect().left;
    var targetL = xianInkL - copyL;
    var targetW = changInkR - xianInkL;
    if (targetW <= 0) return;
    mid.style.marginLeft = targetL.toFixed(2) + 'px';
    mid.style.width = targetW.toFixed(2) + 'px';
    [].slice.call(mid.querySelectorAll('.theater-big')).forEach(function (el) {
      el.style.fontSize = '';
      var base = parseFloat(getComputedStyle(el).fontSize); // CSS clamp 基准
      var natural = el.scrollWidth;
      if (natural <= 0) return;
      var fs = base * targetW / natural;
      el.style.fontSize = fs.toFixed(2) + 'px';
      // 墨迹校准：把字号按「目标墨迹宽 / 当前墨迹宽」再缩放一次
      var inkW = inkEdge(el, 'right') - inkEdge(el, 'left');
      if (inkW > 0) el.style.fontSize = (fs * targetW / inkW).toFixed(2) + 'px';
    });
  }

  var refreshRaf = null;
  function refreshAll() {
    fitText();
    alignTheaterBig();
    if (refreshRaf) cancelAnimationFrame(refreshRaf);
    // 双 rAF：等样式重排 + 绘制完成后再测量，坐标最稳
    refreshRaf = requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        syncFooterPortraitBottom();
        alignTheaterBig();
        if (window.ScrollTrigger) ScrollTrigger.refresh();
      });
    });
  }
  fitText();
  alignTheaterBig();
  window.addEventListener('load', refreshAll);
  // 字体就绪后 refresh（字体加载会改变 h1/font-size 与测量盒）
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(refreshAll);
  // 首屏 4 张图逐张加载完也 refresh（object-fit 下不影响 hero 高度，但保险起见）
  var heroImgs = document.querySelectorAll('.hero-swiper img');
  var heroImgLeft = heroImgs.length;
  heroImgs.forEach(function (img) {
    if (img.complete) { heroImgLeft--; }
    else img.addEventListener('load', function () { if (--heroImgLeft <= 0) refreshAll(); }, { once: true });
  });
  // 兜底：DOMContentLoaded 后 300ms 强制 refresh 一次，覆盖以上事件都错过的情况
  setTimeout(refreshAll, 300);

  // menu overlay
  var menuBtn = document.getElementById('menuBtn');
  var overlay = document.getElementById('overlay');
  var closeBtn = document.getElementById('closeBtn');
  menuBtn.addEventListener('click', function () { overlay.classList.add('open'); });
  closeBtn.addEventListener('click', function () { overlay.classList.remove('open'); });
  overlay.querySelectorAll('a').forEach(function (a) {
    a.addEventListener('click', function () { overlay.classList.remove('open'); });
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') overlay.classList.remove('open');
  });

  // 横屏引导提示：可关闭，localStorage 记住选择
  (function () {
    var tip = document.getElementById('rotateTip');
    var close = document.getElementById('rotateTipClose');
    if (!tip || !close) return;
    var KEY = 'chenRotateTipDismissed';
    try { if (localStorage.getItem(KEY) === '1') tip.classList.add('hidden'); } catch (e) {}
    close.addEventListener('click', function () {
      tip.classList.add('hidden');
      try { localStorage.setItem(KEY, '1'); } catch (e) {}
    });
    // 滚出首屏后自动淡出，避免全程悬浮遮挡底部内容
    var ticking = false;
    function onScrollTip() {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () {
        if (window.scrollY > window.innerHeight * 0.6) tip.classList.add('hidden');
        ticking = false;
      });
    }
    window.addEventListener('scroll', onScrollTip, { passive: true });
  })();

  // 横竖屏切换：让所有 ScrollTrigger 重新测量（布局断点变化后必须 refresh）
  var rzTimer = null;
  function refreshOnRotate() {
    clearTimeout(rzTimer);
    rzTimer = setTimeout(function () {
      refreshAll();
    }, 250);
  }
  window.addEventListener('orientationchange', refreshOnRotate);
  window.addEventListener('resize', refreshOnRotate);
})();
