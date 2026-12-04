(() => {
  'use strict';
  const prefs = window.ThaiNaviPreferences;
  const $ = id => document.getElementById(id);
  const dialog = $('profileDialog');
  const form = $('profileForm');
  let profile = prefs.readProfile();
  let language = prefs.language();
  let returnFocus = null;

  function draftLanguage() {
    return form.elements.learningLanguage.value || language;
  }

  function updatePreview() {
    const isJa = draftLanguage() === 'ja';
    dialog.lang = isJa ? 'ja' : 'ko';
    const gender = form.elements.gender.value;
    $('japaneseReadingSetting').hidden = isJa;
    $('profileTitle').textContent = isJa
      ? (profile ? '学びの設定' : 'あなたの学びを、はじめよう。')
      : (profile ? '학습 설정' : '나만의 학습을 시작하세요');
    $('profileIntro').textContent = '';
    $('profileIntro').hidden = true;
    dialog.removeAttribute('aria-describedby');
    const nicknameLabel = form.querySelector('label[for="profileNickname"]');
    if (nicknameLabel) {
      const secondary = document.createElement('span');
      secondary.lang = isJa ? 'ko' : 'ja';
      secondary.textContent = isJa ? '닉네임 (선택)' : 'ニックネーム（任意）';
      nicknameLabel.replaceChildren(document.createTextNode(isJa ? 'ニックネーム（任意） ' : '닉네임 (선택) '), secondary);
    }
    $('nicknameHint').textContent = '';
    $('nicknameHint').hidden = true;
    $('profileNickname').removeAttribute('aria-describedby');
    $('speechPreviewLabel').textContent = isJa ? '丁寧な言い方' : '정중한 표현';
    $('profileSave').textContent = isJa ? (profile ? '保存する' : '保存して始める') : (profile ? '저장' : '저장하고 시작');
    $('profileCancel').textContent = isJa ? 'キャンセル' : '취소';
    $('profilePrivacy').textContent = isJa
      ? '設定と学習記録は、このブラウザに保存されます。'
      : '설정과 학습 기록은 이 브라우저에 저장됩니다.';
    $('workCourseLegend').textContent = isJa ? '仕事で使う表現' : '업무 교재 선택';
    $('workCourseLegendSecondary').textContent = isJa ? '업무 교재 선택' : '仕事で使う表現';
    $('workCourseLegendSecondary').lang = isJa ? 'ko' : 'ja';
    $('workOptionTitle').textContent = isJa ? '一般・現場の仕事 · 200文' : '일반・현장 업무 · 200 문장';
    $('workOptionDescription').textContent = isJa ? '指示・確認・現場のやり取り' : '작업 지시, 확인, 현장 대화';
    $('serviceOptionTitle').textContent = isJa ? '接客・サービス業 · 100文' : '서비스 업무 · 100 문장';
    $('serviceOptionDescription').textContent = isJa ? 'レストラン・コンビニ・カフェなど' : '식당, 편의점, 카페 및 서비스 업무';
    $('workCourseHint').textContent = '';
    $('workCourseHint').hidden = true;
    if (!isJa) {
      $('speechPreviewText').textContent = 'こんにちは。 / 안녕하세요.\nありがとうございます。 / 감사합니다.';
      $('speechPreviewNote').textContent = '「です・ます」는 성별에 관계없이 사용합니다.';
    } else {
      $('speechPreviewText').textContent = 'こんにちは：안녕하세요.\nありがとうございます：감사합니다.';
      $('speechPreviewNote').textContent = '韓国語の丁寧な語尾は性別ではなく、相手との関係や場面に応じて使い分けます。';
    }
  }

  function updateWelcome() {
    const isJa = language === 'ja';
    $('settingsLabel').textContent = isJa ? '設定' : '설정';
    $('settingsButton').setAttribute('aria-label', isJa ? '学習プロフィールの設定' : '학습 프로필 설정');
    $('learnerGreeting').textContent = profile
      ? (profile.nickname ? (isJa ? `${profile.nickname}さん、今日も少しずつ。` : `${profile.nickname}님, 오늘도 조금씩 배워요.`) : (isJa ? '今日も、ひとことから。' : '오늘도 짧은 표현부터 시작해요.'))
      : '';
    $('learnerSpeechTip').textContent = '';
    $('learnerSpeechTip').hidden = true;
  }

  function open(options = {}) {
    returnFocus = document.activeElement;
    form.reset();
    form.elements.learningLanguage.value = language;
    $('profileNickname').value = profile?.nickname || '';
    if (profile) form.elements.gender.value = profile.gender;
    form.elements.workCourse.value = profile?.workCourse === 'service' ? 'service' : 'work';
    $('showJapaneseThaiReading').checked = prefs.get('kn_jp_thai_hint') !== 'off';
    $('profileClose').hidden = !profile;
    $('profileCancel').hidden = !profile;
    updatePreview();
    if (!dialog.open) dialog.showModal();
    if (profile) $('profileNickname').focus();
    if (options.course) form.querySelector('input[name="workCourse"]:checked').focus();
  }

  function close() {
    if (!profile) return;
    dialog.close();
  }

  $('settingsButton').addEventListener('click', open);
  $('profileClose').addEventListener('click', close);
  $('profileCancel').addEventListener('click', close);
  form.addEventListener('change', updatePreview);
  dialog.addEventListener('cancel', event => { if (!profile) event.preventDefault(); });
  dialog.addEventListener('close', () => {
    const target = returnFocus?.isConnected && returnFocus !== document.body ? returnFocus : $('settingsButton');
    target.focus({ preventScroll: true });
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const result = prefs.saveProfile({ nickname: $('profileNickname').value, gender: form.elements.gender.value, workCourse: form.elements.workCourse.value });
    profile = result.profile;
    language = draftLanguage();
    const languageSaved = prefs.set('kn_language', language);
    const readingSaved = prefs.set('kn_jp_thai_hint', $('showJapaneseThaiReading').checked ? 'on' : 'off');
    updateWelcome();
    window.dispatchEvent(new CustomEvent('kn:profile-saved', { detail: { language, profile, persisted: result.persisted && languageSaved && readingSaved } }));
    dialog.close();
  });

  window.ThaiNaviProfile = {
    updateLanguage(value) { language = value === 'th' ? 'th' : 'ja'; updateWelcome(); },
    getProfile() { return profile ? { ...profile } : null; },
    openCourse() { open({ course: true }); }
  };
  updateWelcome();
  if (!profile) open();
})();
