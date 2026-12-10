(() => {
  'use strict';
  const story = document.querySelector('.horizontal-story');
  const scenes = [...document.querySelectorAll('.scene')];
  const previous = document.getElementById('previous-scene');
  const next = document.getElementById('next-scene');
  const dialog = document.getElementById('case-dialog');
  const mediaDialog = document.getElementById('media-dialog');
  const content = document.getElementById('case-content');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const L = window.PortfolioLocale;
  const t = (key, fallback) => L.text(key, fallback);
  const tr = (vi, en) => L.language === 'en' ? en : vi;
  const languageMenu = document.getElementById('language-menu');
  const autoToggle = document.getElementById('autoplay-toggle');
  const AUTO_ADVANCE_MS = 45_000;
  let autoplayEnabled = !reducedMotion.matches;
  try {if (localStorage.getItem('nq-portfolio-autoplay') === 'paused') autoplayEnabled = false;} catch {}
  let autoTimer = 0, autoTick = 0, autoDeadline = 0, autoStarted = 0, autoElapsed = 0, wheelQuietTimer = 0;
  const autoFill = document.getElementById('autoplay-progress-fill');
  let activeMethod = 0, activeSystem = 0;
  let current = 0, frame = 0, wheelAmount = 0, wheelLocked = false, wheelReset, lastFocus, travelFrame = 0, isTravelling = false;
  const escape = (value) => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  document.documentElement.classList.add('motion-ready');

  function stopAutoplay(preserve = false) {
    if (preserve && autoStarted) autoElapsed = Math.min(AUTO_ADVANCE_MS, autoElapsed + performance.now() - autoStarted);
    if (!preserve) autoElapsed = 0;
    clearTimeout(autoTimer); cancelAnimationFrame(autoTick);
    autoTimer = 0; autoTick = 0; autoStarted = 0; autoDeadline = 0;
  }
  function autoplayBlocked() {
    return document.hidden || dialog.open || mediaDialog.open || languageMenu.open || isTravelling || current >= scenes.length - 1;
  }
  function renderAutoplay() {
    const complete = current >= scenes.length - 1;
    const blocked = autoplayBlocked();
    const waiting = autoplayEnabled && blocked && !complete;
    const elapsed = Math.min(AUTO_ADVANCE_MS, autoElapsed + (autoStarted ? performance.now() - autoStarted : 0));
    autoFill.style.transform = `scaleX(${complete ? 1 : Math.max(0, elapsed / AUTO_ADVANCE_MS)})`;
    autoToggle.dataset.state = complete ? 'complete' : !autoplayEnabled ? 'paused' : waiting ? 'waiting' : 'playing';
    autoToggle.disabled = complete;
    autoToggle.setAttribute('aria-pressed', String(autoplayEnabled));
    const label = complete ? tr('Chặng cuối của hành trình', 'Final stage of the journey') : autoplayEnabled ? tr('Tạm dừng tự chuyển; mỗi chặng 45 giây', 'Pause automatic advance; 45 seconds per stage') : tr('Bật tự chuyển; mỗi chặng 45 giây', 'Start automatic advance; 45 seconds per stage');
    autoToggle.setAttribute('aria-label',label); autoToggle.title = label;
    if (autoStarted) autoTick = requestAnimationFrame(renderAutoplay);
  }
  function restartAutoplay(reset = true) {
    stopAutoplay(!reset);
    if (autoplayEnabled && !autoplayBlocked()) {
      autoStarted = performance.now();
      const remaining = Math.max(1, AUTO_ADVANCE_MS - autoElapsed);
      autoDeadline = autoStarted + remaining;
      autoTimer = setTimeout(() => {
        stopAutoplay();
        if (autoplayEnabled && !autoplayBlocked()) go(current + 1);
        else restartAutoplay();
      }, remaining);
    }
    renderAutoplay();
  }
  function holdWheelGesture() {
    clearTimeout(wheelQuietTimer);
    wheelQuietTimer = setTimeout(() => {wheelLocked = false;wheelAmount = 0;}, 500);
  }
  function animateCounters(scene) {
    scene.querySelectorAll('[data-count]').forEach(el => {
      if (el.dataset.animated) return;
      el.dataset.animated = 'true';
      const end = Number(el.dataset.count);
      if (reducedMotion.matches) { el.textContent = end; return; }
      const start = performance.now();
      const tick = now => {
        const p = Math.min((now - start) / 1250, 1);
        el.textContent = Math.round(end * (1 - Math.pow(1 - p, 3)));
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }

  function activate(index, updateUrl = true) {
    const oldScene = scenes[current];
    const moveFocus = oldScene && oldScene.contains(document.activeElement) && index !== current;
    current = Math.max(0, Math.min(scenes.length - 1, index));
    scenes.forEach((scene, i) => {
      const active = i === current;
      scene.classList.toggle('is-active', active);
      scene.inert = !active;
      scene.setAttribute('aria-hidden', active ? 'false' : 'true');
    });
    document.querySelectorAll('.journey-stop[data-scene]').forEach((button, i) => {
      if (button.dataset.scene === scenes[current].id) button.setAttribute('aria-current', 'step');
      else button.removeAttribute('aria-current');
      button.classList.toggle('is-past', i < current);
    });
    // The Welcome cover is a single-screen scene; never restore a stale vertical scroll.
    if (scenes[current].id === 'welcome') scenes[current].scrollTop = 0;
    document.body.dataset.tone = scenes[current].classList.contains('theme-dark') ? 'dark' : 'light';
    previous.disabled = current === 0;
    next.disabled = current === scenes.length - 1;
    document.getElementById('scene-status').textContent = scenes[current].dataset.title;
    updateProgress();
    if (moveFocus) story.focus({preventScroll:true});
    if (updateUrl) history.replaceState(null, '', `#${scenes[current].id}`);
    animateCounters(scenes[current]);
    restartAutoplay();
  }
  function updateProgress() {
    const ratio = Math.max(0, Math.min(1, story.scrollLeft / (story.clientWidth * (scenes.length - 1))));
    document.getElementById('progress-line').style.width = `${ratio * 100}%`;
  }
  function stopTravel() {
    cancelAnimationFrame(travelFrame);
    isTravelling = false;
    story.style.scrollSnapType = '';
  }
  function go(target, instant = false) {
    const index = typeof target === 'string' ? scenes.findIndex(scene => scene.id === target) : target;
    if (index < 0 || index >= scenes.length) return;
    stopAutoplay();
    cancelAnimationFrame(travelFrame);
    const start = story.scrollLeft;
    const end = index * story.clientWidth;
    const distance = end - start;
    document.documentElement.style.setProperty('--travel', distance < 0 ? '-1' : '1');
    if (instant || reducedMotion.matches || Math.abs(distance) < 2) {
      stopTravel();
      story.scrollTo({left:end,behavior:'instant'});
      activate(index);
      return;
    }
    isTravelling = true;
    story.style.scrollSnapType = 'none';
    const duration = 1000 + Math.min(Math.abs(distance) / story.clientWidth, 4) * 100;
    const began = performance.now();
    const step = now => {
      const t = Math.min(1, (now - began) / duration);
      const ease = t < .5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2;
      story.scrollTo({left:start + distance * ease,behavior:'instant'});
      updateProgress();
      if (t < 1) travelFrame = requestAnimationFrame(step);
      else {stopTravel();activate(index);}
    };
    travelFrame = requestAnimationFrame(step);
  }
  document.querySelectorAll('[data-scene]').forEach(button => button.addEventListener('click', event => {
    event.preventDefault(); go(button.dataset.scene);
  }));
  previous.addEventListener('click', () => go(current - 1));
  next.addEventListener('click', () => go(current + 1));
  story.addEventListener('scroll', () => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const index = Math.round(story.scrollLeft / story.clientWidth);
      updateProgress();
      if (index !== current) activate(index);
    });
  }, {passive:true});
  story.addEventListener('wheel', event => {
    if (dialog.open || mediaDialog.open || event.ctrlKey) return;
    restartAutoplay();
    if (isTravelling || wheelLocked) {event.preventDefault();holdWheelGesture();return;}
    const scene = scenes[current];
    const horizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY);
    const delta = horizontal ? event.deltaX : event.deltaY;
    if (!horizontal && scene.scrollHeight > scene.clientHeight + 3) {
      const canScrollDown = delta > 0 && scene.scrollTop + scene.clientHeight < scene.scrollHeight - 3;
      const canScrollUp = delta < 0 && scene.scrollTop > 3;
      if (canScrollDown || canScrollUp) return;
    }
    event.preventDefault();
    if (wheelLocked) return;
    wheelAmount += delta * (event.deltaMode === 1 ? 16 : 1);
    clearTimeout(wheelReset);
    wheelReset = setTimeout(() => { wheelAmount = 0; }, 160);
    if (Math.abs(wheelAmount) < 65) return;
    const direction = wheelAmount > 0 ? 1 : -1;
    wheelAmount = 0;
    go(current + direction);
    wheelLocked = true;
    holdWheelGesture();
  }, {passive:false});
  document.addEventListener('keydown', event => {
    if (dialog.open || mediaDialog.open || event.altKey || event.ctrlKey || event.metaKey || event.target.closest('[role="tablist"],details,input,textarea,select,[contenteditable]')) return;
    restartAutoplay();
    if (event.repeat || isTravelling) return;
    if (event.key === 'ArrowRight') { event.preventDefault(); go(current + 1); }
    if (event.key === 'ArrowLeft') { event.preventDefault(); go(current - 1); }
  });
  story.addEventListener('pointerdown', () => {if (isTravelling) stopTravel();}, {passive:true});
  window.addEventListener('resize', () => go(current, true));
  window.addEventListener('hashchange', () => go(location.hash.slice(1)));
  const initial = scenes.findIndex(scene => scene.id === location.hash.slice(1));
  activate(initial >= 0 ? initial : 0, false);
  requestAnimationFrame(() => go(current, true));

  const methods = [
    ['Thống nhất cách nghĩ.','Quan sát, lắng nghe và cùng phân tích bản chất vấn đề. Mục tiêu và luận cứ phải rõ để mỗi người hiểu vì sao mình hành động.','Định hướng chung · Phản biện có căn cứ'],
    ['Biến mục tiêu thành hành động.','Breakdown vấn đề, chọn ưu tiên và xác định kế hoạch phù hợp với năng lực từng người. Mỗi đầu việc có mục tiêu, nguồn lực và mốc kiểm soát.','Ưu tiên rõ ràng · Target phù hợp'],
    ['Đồng hành trong triển khai.','Cùng phân tích khi hiệu suất chưa đạt, tháo gỡ điểm nghẽn và hướng dẫn cách xử lý. Trao quyền đi cùng checkpoint, để đội ngũ tự chủ hơn qua từng lần thực hiện.','Coaching · Checkpoint · Trách nhiệm'],
    ['Kiểm định và phát triển.','Đánh giá bằng kết quả thực tế, nhận diện phương pháp tốt để nhân rộng. Đào tạo, điều chuyển theo thế mạnh và tạo cơ hội phát triển lên vai trò mới.','Dữ liệu thực tế · Phát triển năng lực']
  ];
  function setMethod(index, focus = false) {
    activeMethod = index;
    const buttons = [...document.querySelectorAll('[data-method]')];
    buttons.forEach((button, i) => {button.setAttribute('aria-selected', i === index);button.tabIndex = i === index ? 0 : -1;});
    const [title,text,tag] = L.data('methods',methods)[index];
    const panel = document.getElementById('method-panel');
    panel.setAttribute('aria-labelledby', `method-tab-${index}`);
    panel.innerHTML = `<h3>${escape(title)}</h3><p>${escape(text)}</p><span>${escape(tag)}</span>`;
    if (focus) buttons[index].focus();
  }
  document.querySelectorAll('[data-method]').forEach(button => button.addEventListener('click', () => setMethod(Number(button.dataset.method))));

  const systems = [
    ['Nền tảng','Tri thức bắt đầu từ con người.','Quan sát thực tế, kinh nghiệm triển khai và năng lực phán đoán của đội ngũ là đầu vào của hệ thống. Kết quả kinh doanh là căn cứ để kiểm định.'],
    ['Từ thực tiễn','Tích lũy những điều đã học.','Các case, checkpoint và kết quả triển khai được đúc kết để hiểu vì sao một phương án hiệu quả trong bối cảnh cụ thể.'],
    ['Chuẩn hóa năng lực','Biến kinh nghiệm thành cách làm.','Đóng gói phương pháp phân tích và kỹ năng triển khai thành tiêu chuẩn có thể hướng dẫn, kiểm tra và cập nhật.'],
    ['Đo lường','Định danh để kết nối dữ liệu.','CID gắn Creative với sản phẩm, chủ đề và angle. Dữ liệu quảng cáo, bán hàng và CRM được liên kết để nhìn rõ tiến độ thử nghiệm và hiệu suất.'],
    ['Đang phát triển','Để kiến thức có thể kế thừa.','Hệ thống hóa kiến thức sản phẩm, kỹ năng Creative và kinh nghiệm vận hành thành nguồn tham chiếu chung, được cập nhật từ con người và thực tế thị trường.'],
    ['Hệ thống đã xây dựng','Làm rõ điều đang diễn ra.','Năm góc nhìn và khung đánh giá ba tầng giúp theo dõi hiệu suất. Media Buyer tự phân tích, suy luận và quyết định hành động dựa trên diễn biến.'],
    ['Đang phát triển','Hỗ trợ năng lực phán đoán.','Creative Intelligence hướng tới sử dụng tri thức và kỹ năng đã chuẩn hóa để hỗ trợ con người, tăng tính nhất quán và giảm thời gian xử lý.'],
    ['Thử nghiệm cá nhân','Đóng gói sau khi kiểm định.','Auto Ads đang được phát triển và thử nghiệm cho phạm vi cá nhân, kế thừa dữ liệu và quy tắc từ dashboard trước khi cân nhắc triển khai rộng.']
  ];
  function setSystem(index, focus = false) {
    activeSystem = index;
    const buttons = [...document.querySelectorAll('[data-system]')];
    buttons.forEach((button, i) => {button.setAttribute('aria-selected', i === index);button.tabIndex = i === index ? 0 : -1;});
    const [stage,title,text] = L.data('systems',systems)[index];
    const panel = document.getElementById('system-panel');
    panel.setAttribute('aria-labelledby', `system-tab-${index}`);
    panel.innerHTML = `<span class="system-stage">${escape(stage)}</span><h3>${escape(title)}</h3><p>${escape(text)}</p>`;
    if (focus) buttons[index].focus();
  }
  document.querySelectorAll('[data-system]').forEach(button => button.addEventListener('click', () => setSystem(Number(button.dataset.system))));
  document.querySelectorAll('[role="tablist"]').forEach(list => list.addEventListener('keydown', event => {
    const tabs = [...list.querySelectorAll('[role="tab"]')];
    const index = tabs.indexOf(document.activeElement);
    if (index < 0) return;
    let target;
    if (event.key === 'ArrowRight') target = (index + 1) % tabs.length;
    if (event.key === 'ArrowLeft') target = (index + tabs.length - 1) % tabs.length;
    if (event.key === 'Home') target = 0;
    if (event.key === 'End') target = tabs.length - 1;
    if (target === undefined) return;
    event.preventDefault(); event.stopPropagation();
    restartAutoplay();
    if (tabs[target].dataset.method !== undefined) setMethod(target, true); else setSystem(target, true);
  }));

  const footnotes = {
    'skylink-growth':'NMV là doanh thu sau hoàn/hủy. CIR là tỷ lệ chi phí/NMV. Kết quả được tạo nên từ sự phối hợp giữa Performance, Sales và lãnh đạo.',
    'unico-commercial':'Các chỉ số phản ánh kết quả ở phạm vi thương hiệu. Phân vai TikTok, Facebook và Shopee là chiến lược triển khai; luồng chuyển đổi liên nền tảng chưa được đo lường trực tiếp.',
    'one-b2c':'Ume được phát triển trên nền thương hiệu và mạng lưới đại lý hiện hữu. Kết quả sản phẩm mới là đóng góp phối hợp của Founder, R&D, Marketing và Sales.',
    'marketing-intelligence':'Dashboard đã được quan sát trong quá trình audit. Creative Intelligence đang phát triển; Auto Ads đang thử nghiệm cá nhân.'
  };
  let evidenceItems = [];
  let mediaFocus;
  const evidencePromise = fetch('evidence.json').then(response => {
    if (!response.ok) throw new Error('Evidence unavailable');
    return response.json();
  }).then(items => {evidenceItems = items;return items;}).catch(() => []);
  function evidenceMarkup(caseId, evidence) {
    const items = evidence.filter(item => item.case === caseId);
    if (!items.length) return '';
    return `<section class="case-evidence"><h3>${escape(t('projectEvidence','Tư liệu dự án'))}</h3><div class="evidence-grid">${items.map(item => `<button class="evidence-card" data-evidence="${escape(item.id)}"><img src="${escape(item.src)}" alt="${escape(item.alt)}" loading="lazy"><span class="evidence-caption"><strong>${escape(item.title)}</strong><span>${escape(item.caption)}</span></span></button>`).join('')}</div></section>`;
  }
  async function openEvidence(id, trigger) {
    stopAutoplay();
    await L.ready();
    const evidence = await L.evidence(evidencePromise);
    const item = evidence.find(asset => asset.id === id);
    if (!item) {restartAutoplay();return;}
    mediaFocus = trigger;
    const img = document.getElementById('media-image');
    img.src = item.src;
    img.alt = item.alt;
    img.onload = () => img.style.setProperty('--native-width', `${Math.max(1500, img.naturalWidth)}px`);
    document.getElementById('media-caption').textContent = `${item.title}. ${item.caption}`;
    mediaDialog.classList.remove('is-zoomed');
    document.getElementById('media-zoom').setAttribute('aria-pressed','false');
    document.getElementById('media-zoom').textContent = t('zoomIn','Phóng lớn');
    mediaDialog.showModal();
    restartAutoplay();
    document.getElementById('close-media').focus({preventScroll:true});
  }
  document.addEventListener('click', event => {
    const button = event.target.closest('[data-evidence]');
    if (button) openEvidence(button.dataset.evidence, button);
  });
  function toggleMediaZoom() {
    const zoomed = mediaDialog.classList.toggle('is-zoomed');
    document.getElementById('media-zoom').setAttribute('aria-pressed', String(zoomed));
    document.getElementById('media-zoom').textContent = zoomed ? t('fitToScreen','Vừa màn hình') : t('zoomIn','Phóng lớn');
  }
  document.getElementById('media-zoom').addEventListener('click', toggleMediaZoom);
  document.getElementById('media-image').addEventListener('click', toggleMediaZoom);
  document.getElementById('close-media').addEventListener('click', () => mediaDialog.close());
  mediaDialog.addEventListener('close', () => {if(mediaFocus?.isConnected)mediaFocus.focus({preventScroll:true});restartAutoplay();});
  const yhl = {
    id:'yhl-commerce',eyebrow:'YHL · ONLINE & LIVESTREAM',title:'Mở rộng quy mô Livestream Commerce',
    shortSummary:'Kết nối hệ sinh thái nội dung, sản phẩm phễu, Paid Media và nhịp chuyển đổi của Sales.',
    metrics:[{value:'116 tỷ',label:'VND doanh thu Online & Livestream tháng 01/2020'},{value:'3.000–5.000',label:'đơn/ngày được duy trì, cao điểm 8.000'},{value:'10–12 tỷ',label:'VND ngân sách Meta Ads/tháng'}],
    context:'Hoạt động Online và Livestream cần mở rộng liên tục từ tệp khách hàng mới, nội dung sản phẩm và chương trình thương mại; giữ nhịp giữa nguồn traffic và khả năng chuyển đổi.',
    role:'Deputy Head of Marketing & Digital Marketing Manager, kiêm hỗ trợ Marketing chiến lược cho CEO/Founder. Cùng Trưởng phòng Marketing xây mở rộng phòng từ 3 lên 22 người, bao gồm bản thân.',
    decisions:[{title:'Phân vai hệ sinh thái nội dung',text:'Tổ chức fanpage Founder, kênh thương hiệu và page theo sản phẩm với nhận diện đồng bộ; kết nối thông điệp, nội dung và livestream.'},{title:'Kết hợp sản phẩm phễu và nhịp ngân sách',text:'Cùng CEO chọn sản phẩm phễu, combo và kịch bản thương mại. Phân bổ khoảng 80% ngân sách cho Livestream và 20% cho Reach; điều chỉnh chi tiêu theo tương tác và thời điểm ưu đãi.'},{title:'Giữ nhịp Marketing–Sales',text:'Phối hợp Sales và công cụ chốt đơn để đáp ứng lượng khách từ livestream; cùng đội ngũ điều chỉnh nội dung và triển khai theo mục tiêu doanh thu.'}],
    outcomes:['Doanh thu cuối cùng Online & Livestream đạt 116 tỷ VND trong tháng 01/2020.','Số đơn tăng từ 600–1.000 lên 3.000–5.000 đơn/ngày, duy trì xuyên suốt; cao điểm đạt 8.000 đơn/ngày.'],
    learning:'Hiệu quả livestream đến từ sự phối hợp giữa nội dung, sản phẩm, thời điểm đầu tư media và khả năng chuyển đổi của Sales.',
    evidenceNote:'116 tỷ VND là doanh thu Online & Livestream, không gồm Offline. Các kết quả thuộc hoạt động phối hợp của toàn đội; cao điểm 8.000 đơn/ngày không được gắn riêng với tháng 01/2020.'
  };
  const casesPromise = fetch('cases.json').then(response => {
    if (!response.ok) throw new Error('Case data unavailable');
    return response.json();
  }).then(cases => new Map([...cases,yhl].map(item => [item.id,item])));
  casesPromise.catch(() => {});
  async function openCase(id, trigger) {
    stopAutoplay();
    lastFocus = trigger;
    content.innerHTML = `<div class="case-body"><h2 id="case-dialog-title">${escape(t('caseLoading','Đang mở case study…'))}</h2></div>`;
    dialog.showModal();
    restartAutoplay();
    dialog.scrollTop = 0;
    try {
      await L.ready();
      const [cases,evidence] = await Promise.all([L.cases(casesPromise),L.evidence(evidencePromise)]);
      const item = cases.get(id);
      if (!item) throw new Error('Case not found');
      content.innerHTML = `<div class="case-body"><p class="eyebrow">${escape(item.eyebrow)}</p><h2 id="case-dialog-title">${escape(item.title)}</h2><p class="case-intro">${escape(item.shortSummary)}</p><div class="case-stats">${item.metrics.map(m=>`<div><strong>${escape(m.value)}</strong><span>${escape(m.label)}</span></div>`).join('')}</div><div class="case-context"><div><h3>${escape(t('context','Bối cảnh'))}</h3><p>${escape(item.context)}</p></div><div><h3>${escape(t('myRole','Vai trò của tôi'))}</h3><p>${escape(item.role)}</p></div></div><h4>${escape(t('keyDecisions','Những quyết định trọng tâm'))}</h4>${item.decisions.map(d=>`<div class="case-decision"><h3>${escape(d.title)}</h3><p>${escape(d.text)}</p></div>`).join('')}<div class="case-outcomes"><h3>${escape(t('outcomes','Kết quả'))}</h3><ul>${item.outcomes.map(o=>`<li>${escape(o)}</li>`).join('')}</ul></div><p class="case-learning">${escape(item.learning)}</p><p class="case-footnote">${escape(L.data('footnotes',footnotes)[id] || item.evidenceNote)}</p><div class="case-footer-actions"><button class="button button-dark" data-close-detail>${escape(t('backToPortfolio','Về Portfolio'))}</button><a class="text-button" data-cv href="${L.cvUrl()}" download>${escape(tr('Tải CV của mình nhen !!!','Download CV'))}</a></div></div>`;
      content.querySelector('[data-close-detail]').addEventListener('click', () => dialog.close());
      const context = content.querySelector('.case-context');
      if (context) context.insertAdjacentHTML('afterend', evidenceMarkup(id,evidence));
      document.getElementById('close-case').focus({preventScroll:true});
    } catch {
      content.innerHTML = `<div class="case-body"><h2 id="case-dialog-title">${escape(t('caseLoadErrorTitle','Chưa tải được nội dung.'))}</h2><p class="case-intro">${escape(t('caseLoadErrorText','Bạn có thể đóng và mở lại case, hoặc xem nội dung trong CV.'))}</p><a class="button button-dark" data-cv href="${L.cvUrl()}" download>${escape(tr('Tải CV của mình nhen !!!','Download CV'))}</a></div>`;
    }
  }
  document.querySelectorAll('[data-case]').forEach(button => button.addEventListener('click', () => openCase(button.dataset.case,button)));
  document.getElementById('close-case').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right) dialog.close();
  });
  dialog.addEventListener('close', () => {if (lastFocus?.isConnected) lastFocus.focus({preventScroll:true});restartAutoplay();});

  let toastTimer;
  function toast(message) {
    const el = document.getElementById('toast');
    el.textContent = message;el.classList.add('visible');
    clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('visible'),3200);
  }
  document.querySelector('.copy-email').addEventListener('click', async () => {
    try {await navigator.clipboard.writeText('nguyenkhacquan3194@gmail.com');toast(t('emailCopied','Đã sao chép địa chỉ email.'));}
    catch {toast('Email: nguyenkhacquan3194@gmail.com');}
  });
  autoToggle.addEventListener('click', () => {
    const wasEnabled = autoplayEnabled;
    autoplayEnabled = !autoplayEnabled;
    try {localStorage.setItem('nq-portfolio-autoplay',autoplayEnabled ? 'playing' : 'paused');} catch {}
    // Pause freezes the champagne progress line, resume continues from the same point.
    restartAutoplay(false);
  });
  document.addEventListener('pointerdown', event => {if (!event.target.closest('#autoplay-toggle,.language-menu')) restartAutoplay();}, {passive:true});
  scenes.forEach(scene => scene.addEventListener('scroll', () => {if (!isTravelling) restartAutoplay();}, {passive:true}));
  document.addEventListener('visibilitychange',() => restartAutoplay(false));
  languageMenu.addEventListener('toggle',() => restartAutoplay(false));
  reducedMotion.addEventListener('change', () => {if (reducedMotion.matches) autoplayEnabled = false;restartAutoplay(false);});
  window.addEventListener('portfolio:language', () => {
    setMethod(activeMethod);setSystem(activeSystem);activate(current,false);
    document.getElementById('media-zoom').textContent = t('zoomIn','Phóng lớn');
    L.updateDownloads();
  });
  window.addEventListener('portfolio:notice', event => toast(event.detail));
  L.init();
})();
