import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import SkillFlagCard from '../components/SkillFlagCard.jsx';
import { apiFetch } from '../services/api.js';

function formatTimer(totalSec) {
  const mins = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const secs = String(totalSec % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

export default function RecruiterMeetPage({ appData, onRefresh }) {
  const navigate = useNavigate();
  const { user, vacancies = [], activeVacancyId, userSkills = [], skillsCatalog = [] } = appData;

  const [selectedVacancyId, setSelectedVacancyId] = useState(
    activeVacancyId || vacancies[0]?.id || ''
  );
  const [language, setLanguage] = useState('uk'); // 'uk' | 'en'
  const [meetState, setMeetState] = useState(null);
  const [meetSummary, setMeetSummary] = useState(null);
  const [callSeconds, setCallSeconds] = useState(0);

  // Стан STT / TTS / камери
  const [isRecording, setIsRecording] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [ttsMuted, setTtsMuted] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraError, setCameraError] = useState(null);
  const [micError, setMicError] = useState(null);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [usedHint, setUsedHint] = useState(false);
  const [showHintBox, setShowHintBox] = useState(false);

  const videoRef = useRef(null);
  const camStreamRef = useRef(null);
  const micStreamRef = useRef(null);
  const recognitionRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const transcriptRef = useRef('');

  const isCallActive = Boolean(meetState && !meetSummary);

  // Таймер дзвінка
  useEffect(() => {
    if (!isCallActive) return;
    const id = setInterval(() => setCallSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [isCallActive]);

  // Прив'язка потоку вебкамери до <video>
  useEffect(() => {
    if (cameraOn && videoRef.current && camStreamRef.current) {
      videoRef.current.srcObject = camStreamRef.current;
    }
  }, [cameraOn, isCallActive]);

  // Прибирання всіх ресурсів (камера, мікрофон, TTS) при виході зі сторінки
  useEffect(() => {
    return () => {
      stopSpeechSynthesis();
      stopCameraStream();
      stopMicHardware();
    };
  }, []);

  // ========================== TTS (Озвучка рекрутера) ==========================
  const stopSpeechSynthesis = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  };

  const speakRecruiterText = (text, langCode = language) => {
    if (ttsMuted || !text || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      const targetLang = langCode === 'en' ? 'en-US' : 'uk-UA';
      utterance.lang = targetLang;
      utterance.rate = 1.0;

      const voices = window.speechSynthesis.getVoices();
      const matchedVoice =
        voices.find((v) => v.lang.toLowerCase().startsWith(langCode === 'en' ? 'en' : 'uk')) ||
        voices.find((v) => v.lang.toLowerCase().startsWith('en'));
      if (matchedVoice) utterance.voice = matchedVoice;

      utterance.onstart = () => setIsSpeaking(true);
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);

      window.speechSynthesis.speak(utterance);
    } catch {
      setIsSpeaking(false);
    }
  };

  // ========================== Вебкамера (опціональна) ==========================
  const stopCameraStream = () => {
    if (camStreamRef.current) {
      camStreamRef.current.getTracks().forEach((t) => t.stop());
      camStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraOn(false);
  };

  const toggleCamera = async () => {
    setCameraError(null);
    if (cameraOn) {
      stopCameraStream();
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Ваш браузер не підтримує доступ до камери.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      camStreamRef.current = stream;
      setCameraOn(true);
    } catch {
      setCameraError('Немає доступу до вебкамери (можна продовжувати лише голосом).');
    }
  };

  // ========================== STT + Запис аудіо ==========================
  const stopMicHardware = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
  };

  const startVoiceRecording = async () => {
    setMicError(null);
    stopSpeechSynthesis();
    audioChunksRef.current = [];
    transcriptRef.current = liveTranscript;

    // 1. Запускаємо браузерний SpeechRecognition для живих субтитрів
    const SpeechRecognitionAPI =
      typeof window !== 'undefined' &&
      (window.SpeechRecognition || window.webkitSpeechRecognition);

    if (SpeechRecognitionAPI) {
      try {
        const recognition = new SpeechRecognitionAPI();
        recognition.lang = language === 'en' ? 'en-US' : 'uk-UA';
        recognition.continuous = true;
        recognition.interimResults = true;

        let finalPart = liveTranscript ? `${liveTranscript.trim()} ` : '';
        recognition.onresult = (event) => {
          let interim = '';
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const phrase = event.results[i][0].transcript;
            if (event.results[i].isFinal) {
              finalPart += `${phrase} `;
            } else {
              interim += phrase;
            }
          }
          const combined = (finalPart + interim).trim();
          transcriptRef.current = combined;
          setLiveTranscript(combined);
        };
        recognition.onerror = () => {
          // Якщо браузерний STT дав збій — аудіо все одно записується через MediaRecorder для Gemini
        };
        recognition.start();
        recognitionRef.current = recognition;
      } catch {
        // fallback на MediaRecorder
      }
    }

    // 2. Запускаємо MediaRecorder для нативного розпізнавання голосу через Gemini на бекенді
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia && typeof MediaRecorder !== 'undefined') {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        micStreamRef.current = stream;
        const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';
        const recorder = mimeType
          ? new MediaRecorder(stream, { mimeType })
          : new MediaRecorder(stream);

        recorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) {
            audioChunksRef.current.push(e.data);
          }
        };
        recorder.start();
        mediaRecorderRef.current = recorder;
        setIsRecording(true);
      } catch {
        if (!recognitionRef.current) {
          setMicError('Не вдалося отримати доступ до мікрофона — ви можете написати відповідь текстом нижче.');
        } else {
          setIsRecording(true);
        }
      }
    } else if (recognitionRef.current) {
      setIsRecording(true);
    } else {
      setMicError('Мікрофон недоступний у цьому браузері — скористайтеся текстовим полем відповіді.');
    }
  };

  const stopRecordingAndSend = async () => {
    setIsRecording(false);
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }

    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      const audioBlob = await new Promise((resolve) => {
        recorder.onstop = () => {
          const blob = new Blob(audioChunksRef.current, {
            type: recorder.mimeType || 'audio/webm'
          });
          resolve(blob);
        };
        recorder.stop();
      });
      mediaRecorderRef.current = null;
      stopMicHardware();

      // Конвертуємо аудіо у base64 для Gemini (якщо файл <= 4MB)
      let audioBase64 = null;
      let audioMimeType = audioBlob.type || 'audio/webm';
      if (audioBlob.size > 500 && audioBlob.size < 4 * 1024 * 1024) {
        audioBase64 = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => {
            const dataUrl = String(reader.result || '');
            resolve(dataUrl.includes(',') ? dataUrl.split(',')[1] : null);
          };
          reader.readAsDataURL(audioBlob);
        });
      }

      await sendCandidateAnswer({
        transcript: transcriptRef.current || liveTranscript,
        audioBase64,
        audioMimeType: audioMimeType.split(';')[0]
      });
    } else {
      stopMicHardware();
      if ((transcriptRef.current || liveTranscript).trim()) {
        await sendCandidateAnswer({ transcript: transcriptRef.current || liveTranscript });
      }
    }
  };

  // ========================== API-взаємодія міту ==========================
  const handleStartCall = async () => {
    setMicError(null);
    setMeetSummary(null);
    setCallSeconds(0);
    setUsedHint(false);
    setShowHintBox(false);
    setLiveTranscript('');
    transcriptRef.current = '';
    setIsSending(true);

    try {
      const data = await apiFetch('/api/meet/start', {
        method: 'POST',
        body: JSON.stringify({
          vacancyId: selectedVacancyId,
          language
        })
      });
      setMeetState(data);
      const firstMsg = data.messages?.[0]?.text;
      if (firstMsg) {
        speakRecruiterText(firstMsg, data.language);
      }
    } catch (err) {
      setMicError(err.message);
    } finally {
      setIsSending(false);
    }
  };

  const sendCandidateAnswer = async ({
    transcript = liveTranscript,
    audioBase64 = null,
    audioMimeType = 'audio/webm'
  }) => {
    if (!meetState?.sessionId) return;
    if (!audioBase64 && !String(transcript || '').trim()) {
      setMicError('Скажіть або введіть відповідь перед відправкою.');
      return;
    }

    setIsSending(true);
    setMicError(null);
    try {
      const data = await apiFetch('/api/meet/turn', {
        method: 'POST',
        body: JSON.stringify({
          sessionId: meetState.sessionId,
          transcript: String(transcript || '').trim(),
          audioBase64,
          audioMimeType,
          usedHint
        })
      });
      onRefresh(data);
      setMeetState(data.meetState);
      setLiveTranscript('');
      transcriptRef.current = '';
      setUsedHint(false);
      setShowHintBox(false);

      const replyText = data.meetState?.lastTurn?.recruiterReply;
      if (replyText) {
        speakRecruiterText(replyText, data.meetState.language);
      }
    } catch (err) {
      setMicError(err.message);
    } finally {
      setIsSending(false);
    }
  };

  const handleFinishCall = async () => {
    stopSpeechSynthesis();
    stopMicHardware();
    stopCameraStream();
    setIsRecording(false);

    if (!meetState?.sessionId) return;
    setIsSending(true);
    try {
      const data = await apiFetch('/api/meet/finish', {
        method: 'POST',
        body: JSON.stringify({ sessionId: meetState.sessionId })
      });
      onRefresh(data);
      setMeetSummary(data.meetSummary);
    } catch (err) {
      setMicError(err.message);
    } finally {
      setIsSending(false);
    }
  };

  const latestRecruiterMessage =
    [...(meetState?.messages || [])].reverse().find((m) => m.role === 'recruiter') || null;

  const activeSkillId =
    meetState?.activeStep?.skillId || meetState?.lastTurn?.evaluatedSkillId || null;

  const activeSkillObj =
    userSkills.find((us) => us.skillId === activeSkillId) ||
    (activeSkillId
      ? {
          skillId: activeSkillId,
          skillName:
            skillsCatalog.find((s) => s.id === activeSkillId)?.name ||
            meetState?.activeStep?.skillName ||
            activeSkillId,
          category: skillsCatalog.find((s) => s.id === activeSkillId)?.category || 'Tech',
          effectiveMasteryScore: 45,
          approvalThreshold: 75,
          effectiveStatus: 'claimed',
          passedTest: false,
          passedTheory: false,
          passedCoding: false,
          knowledgeGaps: []
        }
      : null);

  const initials = (user?.name || 'К')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div>
      {/* Шапка сторінки «Міт із рекрутером» */}
      <div className="glass-card" style={{ marginBottom: '20px' }}>
        <div className="page-header-row">
          <div>
            <span className="skill-category-tag">🎥 Голосовий AI-дзвінок • STT + TTS + Gemini</span>
            <h1 style={{ margin: '4px 0 6px', fontSize: '1.55rem', color: 'var(--heading-color)' }}>
              Міт із технічним рекрутером
            </h1>
            <p style={{ margin: 0, color: 'var(--slate-700)', fontSize: '0.9rem' }}>
              Реалістична симуляція співбесіди голосом: рекрутер озвучує питання, слухає твою відповідь, ставить уточнення та одразу оновлює флажки скілів.
            </p>
          </div>

          {!isCallActive && (
            <div className="inline-action-row" style={{ gap: '10px' }}>
              <select
                className="select-field select-responsive"
                value={selectedVacancyId}
                onChange={(e) => setSelectedVacancyId(e.target.value)}
              >
                {vacancies.map((v) => (
                  <option key={v.id} value={v.id}>
                    [{v.track}] {v.title}
                  </option>
                ))}
              </select>

              <div className="inline-action-row" style={{ gap: '6px' }}>
                <button
                  type="button"
                  className={language === 'uk' ? 'btn-primary' : 'btn-secondary'}
                  style={{ padding: '8px 12px' }}
                  onClick={() => setLanguage('uk')}
                >
                  🇺🇦 Українська
                </button>
                <button
                  type="button"
                  className={language === 'en' ? 'btn-primary' : 'btn-secondary'}
                  style={{ padding: '8px 12px' }}
                  onClick={() => setLanguage('en')}
                >
                  🇬🇧 IT English
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* СТАН 1: ЛОБІ ПЕРЕД ДЗВІНКОМ */}
      {!meetState && !meetSummary && (
        <div className="glass-card glass-card-strong" style={{ textAlign: 'center', padding: '36px 20px' }}>
          <div className="meet-lobby-avatar">👩‍💼</div>
          <h2 style={{ margin: '12px 0 8px', color: 'var(--heading-color)' }}>
            Готова приєднатися до дзвінка?
          </h2>
          <p style={{ maxWidth: '580px', margin: '0 auto 20px', color: 'var(--slate-700)', fontSize: '0.93rem' }}>
            Тебе чекає {language === 'en' ? 'Elena (Technical Recruiter)' : 'Олена (технічний рекрутер)'}. Можна говорити в мікрофон (працюють живі субтитри STT + аналіз аудіо через Gemini), вмикати опціональну вебкамеру або відповідати текстом.
          </p>

          <div className="inline-action-row" style={{ justifyContent: 'center', gap: '12px' }}>
            <button
              type="button"
              className="btn-primary"
              style={{ padding: '12px 24px', fontSize: '0.98rem' }}
              disabled={isSending}
              onClick={handleStartCall}
            >
              {isSending ? '⏳ Підключаємося...' : '🎥 Приєднатися до міту'}
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={toggleCamera}
            >
              {cameraOn ? '📷 Камера: Увімкнена' : '📷 Перевірити камеру'}
            </button>
          </div>

          {cameraOn && (
            <div style={{ marginTop: '18px', display: 'flex', justifyContent: 'center' }}>
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="meet-preview-video"
              />
            </div>
          )}

          {(cameraError || micError) && (
            <div style={{ marginTop: '12px', color: 'var(--amber-600)', fontSize: '0.85rem', fontWeight: 600 }}>
              ⚠️ {cameraError || micError}
            </div>
          )}
        </div>
      )}

      {/* СТАН 2: АКТИВНИЙ ДЗВІНОК У СТИЛІ GOOGLE MEET */}
      {isCallActive && (
        <div>
          {/* Верхній бар статусу дзвінка */}
          <div className="meet-topbar glass-card">
            <div className="inline-action-row">
              <span className="meet-live-dot" />
              <strong style={{ color: 'var(--heading-color)' }}>
                {meetState.vacancyTitle}
              </strong>
              <span className="status-pill claimed">
                {meetState.language === 'en' ? '🇬🇧 IT English' : '🇺🇦 Українська'}
              </span>
            </div>

            <div className="inline-action-row">
              <span className="stage-chip">
                Етап {Math.min((meetState.currentStepIndex || 0) + 1, meetState.totalSteps || 1)} / {meetState.totalSteps || 1}
              </span>
              <span className="stage-chip">⏱ {formatTimer(callSeconds)}</span>
            </div>
          </div>

          {/* Дві плитки учасників дзвінка (AI Рекрутер + Кандидат) */}
          <div className="meet-stage-grid">
            {/* Плитка 1: AI-Рекрутер */}
            <div className={`meet-video-tile recruiter-tile ${isSpeaking ? 'speaking' : ''}`}>
              <div className="meet-tile-badge">
                {isSpeaking
                  ? '🔊 Говорить...'
                  : isSending
                  ? '🤔 Аналізує відповідь...'
                  : '🎧 Слухає тебе'}
              </div>

              <div className="meet-avatar-circle recruiter">👩‍💼</div>

              <div className={`meet-sound-wave ${isSpeaking ? 'active' : ''}`} aria-hidden="true">
                <span />
                <span />
                <span />
                <span />
                <span />
              </div>

              <div className="meet-tile-footer">
                <span className="meet-participant-name">{meetState.recruiterName}</span>
                {latestRecruiterMessage && (
                  <button
                    type="button"
                    className="meet-mini-btn"
                    onClick={() => speakRecruiterText(latestRecruiterMessage.text, meetState.language)}
                    title="Повторити питання голосом"
                  >
                    🔁 Повторити
                  </button>
                )}
              </div>
            </div>

            {/* Плитка 2: Кандидат (вебкамера опціонально або аватар) */}
            <div className={`meet-video-tile candidate-tile ${isRecording ? 'recording' : ''}`}>
              <div className="meet-tile-badge">
                {isRecording ? '🔴 Запис голосу (STT)...' : cameraOn ? '📷 Камера активна' : '🎙️ Готовий до відповіді'}
              </div>

              {cameraOn ? (
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="meet-live-video"
                />
              ) : (
                <>
                  <div className="meet-avatar-circle candidate">{initials}</div>
                  <div className={`meet-sound-wave candidate-wave ${isRecording ? 'active' : ''}`} aria-hidden="true">
                    <span />
                    <span />
                    <span />
                    <span />
                    <span />
                  </div>
                </>
              )}

              <div className="meet-tile-footer">
                <span className="meet-participant-name">{user?.name} (Ви)</span>
                <span style={{ fontSize: '0.75rem', opacity: 0.85 }}>
                  {isRecording ? 'Мікрофон увімкнено' : 'Мікрофон на паузі'}
                </span>
              </div>
            </div>
          </div>

          {/* Живі субтитри останньої репліки рекрутера */}
          {latestRecruiterMessage && (
            <div className="glass-card glass-card-strong" style={{ marginTop: '14px', padding: '16px 20px' }}>
              <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--sky-600)', textTransform: 'uppercase', marginBottom: '4px' }}>
                💬 {meetState.recruiterName} {latestRecruiterMessage.isFollowUp ? '• Уточнююче питання' : `• ${latestRecruiterMessage.skillName}`}
              </div>
              <div style={{ fontSize: '1.02rem', fontWeight: 600, color: 'var(--heading-color)' }}>
                {latestRecruiterMessage.text}
              </div>

              {showHintBox && meetState.activeStep?.hint && (
                <div
                  style={{
                    marginTop: '10px',
                    background: 'var(--amber-100)',
                    color: '#92400e',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    fontSize: '0.86rem'
                  }}
                >
                  <strong>💡 Підказка:</strong> {meetState.activeStep.hint}
                </div>
              )}
            </div>
          )}

          {/* Нижня панель керування дзвінком (Google Meet Dock) */}
          <div className="meet-controls-dock glass-card">
            {!isRecording ? (
              <button
                type="button"
                className="meet-dock-btn mic-ready"
                disabled={isSending}
                onClick={startVoiceRecording}
              >
                🎙️ Говорити (STT)
              </button>
            ) : (
              <button
                type="button"
                className="meet-dock-btn mic-recording"
                onClick={stopRecordingAndSend}
              >
                ⏹ Зупинити і відповісти
              </button>
            )}

            <button
              type="button"
              className={`meet-dock-btn ${cameraOn ? 'active-pill' : ''}`}
              onClick={toggleCamera}
            >
              {cameraOn ? '📷 Вимкнути камеру' : '📷 Камера'}
            </button>

            <button
              type="button"
              className={`meet-dock-btn ${ttsMuted ? 'muted-pill' : ''}`}
              onClick={() => {
                if (!ttsMuted) stopSpeechSynthesis();
                setTtsMuted((m) => !m);
              }}
            >
              {ttsMuted ? '🔇 Озвучка вимк.' : '🔊 Озвучка увімк.'}
            </button>

            <button
              type="button"
              className="meet-dock-btn"
              disabled={!meetState.activeStep?.hint}
              onClick={() => {
                setUsedHint(true);
                setShowHintBox(true);
              }}
            >
              💡 Підказка
            </button>

            <button
              type="button"
              className="meet-dock-btn hangup-btn"
              disabled={isSending}
              onClick={handleFinishCall}
            >
              ☎️ Завершити дзвінок
            </button>
          </div>

          {(cameraError || micError) && (
            <div
              className="glass-card"
              style={{
                marginTop: '12px',
                padding: '10px 14px',
                color: 'var(--rose-600)',
                fontWeight: 600,
                fontSize: '0.86rem'
              }}
            >
              ⚠️ {cameraError || micError}
            </div>
          )}

          {/* Нижній двоколонковий блок: Субтитри / Стенограма + Живий Флажок Скіла */}
          <div className="grid-2" style={{ marginTop: '18px', alignItems: 'start' }}>
            {/* Ліворуч: Поле живих субтитрів / текстової відповіді та історія діалогу */}
            <div className="glass-card">
              <h3 style={{ margin: '0 0 10px', fontSize: '1.02rem', color: 'var(--heading-color)' }}>
                📝 Живі субтитри / Відповідь кандидатки
              </h3>
              <textarea
                className="textarea-field"
                rows={3}
                placeholder={
                  language === 'en'
                    ? 'Click "Speak (STT)" above or type your answer here...'
                    : 'Натисніть «Говорити (STT)» вище або введіть відповідь вручну...'
                }
                value={liveTranscript}
                onChange={(e) => {
                  setLiveTranscript(e.target.value);
                  transcriptRef.current = e.target.value;
                }}
              />
              <div className="inline-action-row" style={{ marginTop: '10px', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '0.78rem', color: 'var(--slate-500)' }}>
                  {isRecording ? '🔴 Слухаємо голос...' : 'Можна відредагувати субтитри перед відправкою'}
                </span>
                <button
                  type="button"
                  className="btn-primary"
                  disabled={isSending || isRecording || !liveTranscript.trim()}
                  onClick={() => sendCandidateAnswer({ transcript: liveTranscript })}
                >
                  {isSending ? '⏳ Аналізуємо...' : 'Надіслати відповідь →'}
                </button>
              </div>

              <hr style={{ border: 'none', borderTop: '1px solid var(--sky-200)', margin: '16px 0 12px' }} />

              <h4 style={{ margin: '0 0 10px', fontSize: '0.88rem', color: 'var(--slate-500)' }}>
                Стенограма дзвінка ({meetState.messages?.length || 0})
              </h4>
              <div className="meet-transcript-list">
                {(meetState.messages || []).map((msg) => (
                  <div
                    key={msg.id}
                    className={`meet-bubble ${msg.role === 'candidate' ? 'from-candidate' : 'from-recruiter'}`}
                  >
                    <div style={{ fontSize: '0.72rem', fontWeight: 700, opacity: 0.78, marginBottom: '3px' }}>
                      {msg.role === 'candidate' ? `${user?.name} (Ви)` : meetState.recruiterName}
                    </div>
                    <div style={{ fontSize: '0.88rem' }}>{msg.text}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Праворуч: Живий флажок скіла (Місце #6 <SkillFlagCard />!) та розбір останньої репліки */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {activeSkillObj && (
                <div className="glass-card">
                  <h3 style={{ margin: '0 0 10px', fontSize: '1.02rem', color: 'var(--heading-color)' }}>
                    🚩 Поточний скіл у фокусі міту:
                  </h3>
                  <SkillFlagCard
                    skillName={activeSkillObj.skillName}
                    category={activeSkillObj.category}
                    masteryScore={activeSkillObj.effectiveMasteryScore}
                    approvalThreshold={activeSkillObj.approvalThreshold || 75}
                    status={activeSkillObj.effectiveStatus}
                    forgottenPoints={activeSkillObj.forgottenPoints}
                    seasonConfirmations={activeSkillObj.seasonConfirmations}
                    daysUntilSeasonExpiry={activeSkillObj.daysUntilSeasonExpiry}
                    passedTest={activeSkillObj.passedTest}
                    passedTheory={activeSkillObj.passedTheory}
                    passedCoding={activeSkillObj.passedCoding}
                    knowledgeGaps={activeSkillObj.knowledgeGaps}
                  />
                </div>
              )}

              {meetState.lastTurn && (
                <div className="glass-card glass-card-strong">
                  <div className="page-header-row" style={{ marginBottom: '10px' }}>
                    <h3 style={{ margin: 0, fontSize: '1rem', color: 'var(--heading-color)' }}>
                      📊 Оцінка останньої відповіді
                    </h3>
                    <span
                      className={`status-pill ${
                        meetState.lastTurn.flagMove?.deltaMastery >= 0 ? 'verified' : 'needs_reverification'
                      }`}
                    >
                      Флажок: {meetState.lastTurn.flagMove?.previousMastery}% → {meetState.lastTurn.flagMove?.newMastery}%
                    </span>
                  </div>

                  <div className="inline-action-row" style={{ marginBottom: '10px' }}>
                    <span className="stage-chip">
                      Точність: <strong>{Math.round(meetState.lastTurn.scoreRatio * 100)}%</strong>
                    </span>
                    <span className="stage-chip">
                      Комунікація: <strong>{meetState.lastTurn.communicationScore}%</strong>
                    </span>
                  </div>

                  {meetState.lastTurn.feedback && (
                    <p style={{ margin: '0 0 10px', fontSize: '0.88rem', color: 'var(--slate-700)' }}>
                      {meetState.lastTurn.feedback}
                    </p>
                  )}

                  <div>
                    {(meetState.lastTurn.mentionedConcepts || []).map((c) => (
                      <span key={c} className="concept-tag hit">
                        ✅ {c}
                      </span>
                    ))}
                    {(meetState.lastTurn.missedConcepts || []).map((c) => (
                      <span key={c} className="concept-tag missed">
                        ❌ Пропущено: {c}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* СТАН 3: ПІДСУМКОВИЙ ФІДБЕК ПІСЛЯ ЗАВЕРШЕННЯ ДЗВІНКА */}
      {meetSummary && (
        <div className="glass-card glass-card-strong">
          <div className="page-header-row" style={{ marginBottom: '16px' }}>
            <div>
              <span className="skill-category-tag">✅ Дзвінок завершено • Підсумковий звіт</span>
              <h2 style={{ margin: '4px 0 0', color: 'var(--heading-color)' }}>
                Фідбек рекрутера: {meetSummary.vacancyTitle}
              </h2>
            </div>
            <span className="status-pill verified" style={{ fontSize: '0.95rem', padding: '6px 14px' }}>
              Загальна оцінка: {meetSummary.overallScore}%
            </span>
          </div>

          <div className="grid-4-stats">
            <div className="stat-tile">
              <span className="stat-tile-label">Технічна точність</span>
              <span className="stat-tile-value">{meetSummary.technicalAccuracy}%</span>
            </div>
            <div className="stat-tile">
              <span className="stat-tile-label">Комунікація</span>
              <span className="stat-tile-value" style={{ color: 'var(--emerald-600)' }}>
                {meetSummary.communicationScore}%
              </span>
            </div>
            <div className="stat-tile">
              <span className="stat-tile-label">Опрацьовано питань</span>
              <span className="stat-tile-value">{meetSummary.turnsCount}</span>
            </div>
            <div className="stat-tile">
              <span className="stat-tile-label">Тривалість міту</span>
              <span className="stat-tile-value">{formatTimer(callSeconds)}</span>
            </div>
          </div>

          <p
            style={{
              background: 'var(--surface-subtle)',
              border: '1px solid var(--sky-200)',
              borderRadius: '14px',
              padding: '14px 16px',
              fontSize: '0.96rem',
              fontWeight: 600,
              color: 'var(--heading-color)',
              marginBottom: '18px'
            }}
          >
            👩‍💼 {meetSummary.verdict}
          </p>

          <div className="grid-2" style={{ marginBottom: '18px' }}>
            <div className="skill-flag-card">
              <h4 style={{ margin: '0 0 8px', color: 'var(--emerald-600)' }}>✅ Сильні сторони</h4>
              {meetSummary.strengths.length > 0 ? (
                <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '0.86rem' }}>
                  {meetSummary.strengths.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              ) : (
                <span style={{ fontSize: '0.84rem', color: 'var(--slate-500)' }}>
                  Пройдіть більше питань, щоб зафіксувати сильні теми.
                </span>
              )}
            </div>

            <div className="skill-flag-card">
              <h4 style={{ margin: '0 0 8px', color: 'var(--amber-600)' }}>🗺️ Додано у Roadmap</h4>
              {meetSummary.roadmapAdditions.length > 0 ? (
                <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '0.86rem' }}>
                  {meetSummary.roadmapAdditions.map((g) => (
                    <li key={g}>{g}</li>
                  ))}
                </ul>
              ) : (
                <span style={{ fontSize: '0.84rem', color: 'var(--emerald-600)' }}>
                  Критичних прогалин не виявлено!
                </span>
              )}
            </div>
          </div>

          <div className="inline-action-row" style={{ gap: '10px' }}>
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                setMeetState(null);
                setMeetSummary(null);
              }}
            >
              🔄 Почати новий міт
            </button>
            <button type="button" className="btn-secondary" onClick={() => navigate('/roadmap')}>
              ✈️ Відкрити Roadmap
            </button>
            <button type="button" className="btn-secondary" onClick={() => navigate('/profile')}>
              🚩 Переглянути оновлені скіли
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
