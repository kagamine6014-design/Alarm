// ChronoLux - Premium Clock & Alarm System
document.addEventListener('DOMContentLoaded', () => {
    
    // ==========================================
    // 1. STATE & GLOBAL VARIABLES
    // ==========================================
    let alarms = JSON.parse(localStorage.getItem('alarms')) || [];
    let currentActiveAlarm = null;
    let alarmAudioInterval = null;
    let audioCtx = null;
    let isMuted = false;

    // Stopwatch State
    let swInterval = null;
    let swStartTime = 0;
    let swElapsedTime = 0;
    let swLaps = [];

    // Timer State
    let timerInterval = null;
    let timerTotalDuration = 0; // in seconds
    let timerTimeRemaining = 0; // in seconds
    let isTimerPaused = false;

    // ==========================================
    // 2. DOM ELEMENTS
    // ==========================================
    
    // Tabs Navigation
    const navItems = document.querySelectorAll('.nav-item');
    const tabContents = document.querySelectorAll('.tab-content');

    // Clock DOMs
    const digitalClock = document.getElementById('digital-clock');
    const digitalPeriod = document.getElementById('digital-period');
    const dateDisplay = document.getElementById('date-display');

    // Alarm DOMs
    const btnAddAlarm = document.getElementById('btn-add-alarm');
    const alarmList = document.getElementById('alarm-list');
    const alarmModal = document.getElementById('alarm-modal');
    const btnCloseModal = document.getElementById('btn-close-modal');
    const btnCancelAlarm = document.getElementById('btn-cancel-alarm');
    const btnSaveAlarm = document.getElementById('btn-save-alarm');
    const modalTitle = document.getElementById('modal-title');

    // Alarm Form Inputs
    const inputAlarmTime = document.getElementById('alarm-time');
    const inputAlarmLabel = document.getElementById('alarm-label');
    const inputAlarmSound = document.getElementById('alarm-sound');
    const dayButtons = document.querySelectorAll('.day-btn');
    let selectedDays = []; // 0=Sun, 1=Mon, ..., 6=Sat

    // Alarm Trigger Overlay DOMs
    const alarmTriggerOverlay = document.getElementById('alarm-trigger-overlay');
    const triggerCurrentTime = document.getElementById('trigger-current-time');
    const triggerAlarmLabel = document.getElementById('trigger-alarm-label');
    const btnAlarmSnooze = document.getElementById('btn-alarm-snooze');
    const btnAlarmDismiss = document.getElementById('btn-alarm-dismiss');

    // Stopwatch DOMs
    const swDisplay = document.getElementById('stopwatch-display');
    const btnSwStart = document.getElementById('btn-sw-start');
    const btnSwLap = document.getElementById('btn-sw-lap');
    const btnSwReset = document.getElementById('btn-sw-reset');
    const lapList = document.getElementById('lap-list');

    // Timer DOMs
    const timerDisplay = document.getElementById('timer-display');
    const timerSetup = document.getElementById('timer-setup');
    const timerHours = document.getElementById('timer-hours');
    const timerMinutes = document.getElementById('timer-minutes');
    const timerSeconds = document.getElementById('timer-seconds');
    const btnTimerStart = document.getElementById('btn-timer-start');
    const btnTimerPause = document.getElementById('btn-timer-pause');
    const btnTimerReset = document.getElementById('btn-timer-reset');
    const progressCircle = document.querySelector('.progress-ring__circle');
    const circleRadius = progressCircle.r.baseVal.value;
    const circleCircumference = 2 * Math.PI * circleRadius;

    // Initialize circular progress bar
    progressCircle.style.strokeDasharray = `${circleCircumference} ${circleCircumference}`;
    progressCircle.style.strokeDashoffset = circleCircumference;

    // ==========================================
    // 3. AUDIO SYNTHESIZER (Web Audio API)
    // ==========================================
    function initAudioContext() {
        if (!audioCtx) {
            audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        }
        if (audioCtx.state === 'suspended') {
            audioCtx.resume();
        }
    }

    // Play procedural synth sounds based on selection
    function playAlarmSynthSound(soundType) {
        initAudioContext();
        if (isMuted) return;

        const now = audioCtx.currentTime;
        
        switch (soundType) {
            case 'classic': // Double Beep Classic Chime
                beep(880, 0.1, 'sine', now);
                beep(880, 0.1, 'sine', now + 0.15);
                break;
            case 'pulse': // Modern pulse chord
                beep(440, 0.25, 'triangle', now);
                beep(554.37, 0.25, 'triangle', now); // C#
                beep(659.25, 0.25, 'triangle', now); // E
                break;
            case 'echo': // High-pitched echo ping
                beep(1200, 0.08, 'sine', now, 0.3);
                beep(1200, 0.05, 'sine', now + 0.1, 0.15);
                beep(1200, 0.03, 'sine', now + 0.2, 0.07);
                break;
            case 'alert': // Fast retro sirens
                beep(600, 0.15, 'sawtooth', now, 0.4);
                beep(800, 0.15, 'sawtooth', now + 0.15, 0.4);
                break;
        }
    }

    function beep(frequency, duration, type, startTime, volume = 0.25) {
        const osc = audioCtx.createOscillator();
        const gainNode = audioCtx.createGain();

        osc.connect(gainNode);
        gainNode.connect(audioCtx.destination);

        osc.type = type;
        osc.frequency.setValueAtTime(frequency, startTime);
        
        gainNode.gain.setValueAtTime(volume, startTime);
        gainNode.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

        osc.start(startTime);
        osc.stop(startTime + duration);
    }

    function triggerAlarmAudio(soundType) {
        // Clear previous if any
        if (alarmAudioInterval) clearInterval(alarmAudioInterval);
        
        playAlarmSynthSound(soundType); // instant first play
        alarmAudioInterval = setInterval(() => {
            playAlarmSynthSound(soundType);
        }, 1200);
    }

    function stopAlarmAudio() {
        if (alarmAudioInterval) {
            clearInterval(alarmAudioInterval);
            alarmAudioInterval = null;
        }
    }

    // ==========================================
    // 4. NAVIGATION / TAB SYSTEM
    // ==========================================
    navItems.forEach(item => {
        item.addEventListener('click', () => {
            navItems.forEach(nav => nav.classList.remove('active'));
            tabContents.forEach(content => content.classList.remove('active'));

            item.classList.add('active');
            const activeTabId = item.getAttribute('data-tab');
            document.getElementById(activeTabId).classList.add('active');
        });
    });

    // ==========================================
    // 5. CLOCK MODULE
    // ==========================================
    function updateClock() {
        const now = new Date();
        
        // Digital Clock
        let hours = now.getHours();
        const minutes = String(now.getMinutes()).padStart(2, '0');
        const seconds = String(now.getSeconds()).padStart(2, '0');
        const period = hours >= 12 ? 'PM' : 'AM';
        
        // Convert to 12 hour format
        hours = hours % 12;
        hours = hours ? hours : 12; // 0 should be 12
        const hoursStr = String(hours).padStart(2, '0');

        digitalClock.textContent = `${hoursStr}:${minutes}:${seconds}`;
        digitalPeriod.textContent = period;

        // Date Display
        const options = { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' };
        dateDisplay.textContent = now.toLocaleDateString('ko-KR', options);

        // Check alarms
        checkAlarms(now);
    }

    setInterval(updateClock, 1000);
    updateClock(); // Initial run

    // ==========================================
    // 6. ALARM MODULE
    // ==========================================
    
    // Day Selection Handler in Modal
    dayButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            const dayNum = parseInt(btn.getAttribute('data-day'));
            if (selectedDays.includes(dayNum)) {
                selectedDays = selectedDays.filter(d => d !== dayNum);
                btn.classList.remove('active');
            } else {
                selectedDays.push(dayNum);
                btn.classList.add('active');
            }
        });
    });

    // Open Add Modal
    let editingAlarmId = null;
    btnAddAlarm.addEventListener('click', () => {
        editingAlarmId = null;
        modalTitle.textContent = "새 알람 추가";
        inputAlarmTime.value = "07:00";
        inputAlarmLabel.value = "알람";
        inputAlarmSound.value = "classic";
        selectedDays = [];
        dayButtons.forEach(btn => btn.classList.remove('active'));
        
        alarmModal.classList.add('active');
        initAudioContext(); // Request audio authorization on button interaction
    });

    // Close Modal helpers
    function closeModal() {
        alarmModal.classList.remove('active');
    }
    btnCloseModal.addEventListener('click', closeModal);
    btnCancelAlarm.addEventListener('click', closeModal);

    // Save/Edit Alarm
    btnSaveAlarm.addEventListener('click', () => {
        const timeVal = inputAlarmTime.value;
        const labelVal = inputAlarmLabel.value.trim() || '알람';
        const soundVal = inputAlarmSound.value;

        if (!timeVal) {
            alert('시간을 설정해 주세요.');
            return;
        }

        if (editingAlarmId) {
            // Edit existing
            alarms = alarms.map(alarm => {
                if (alarm.id === editingAlarmId) {
                    return {
                        ...alarm,
                        time: timeVal,
                        label: labelVal,
                        sound: soundVal,
                        days: [...selectedDays],
                        isActive: true
                    };
                }
                return alarm;
            });
        } else {
            // Add new
            const newAlarm = {
                id: Date.now().toString(),
                time: timeVal,
                label: labelVal,
                sound: soundVal,
                days: [...selectedDays],
                isActive: true,
                lastTriggeredDay: null // To prevent re-triggering within the same minute
            };
            alarms.push(newAlarm);
        }

        saveAlarms();
        renderAlarms();
        closeModal();
    });

    function saveAlarms() {
        localStorage.setItem('alarms', JSON.stringify(alarms));
    }

    function renderAlarms() {
        alarmList.innerHTML = '';
        
        if (alarms.length === 0) {
            alarmList.innerHTML = `
                <div class="no-alarms">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" width="48" height="48">
                        <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
                        <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
                    </svg>
                    <p>설정된 알람이 없습니다. 새로운 알람을 추가해보세요!</p>
                </div>
            `;
            return;
        }

        // Sort by time
        const sortedAlarms = [...alarms].sort((a, b) => a.time.localeCompare(b.time));

        sortedAlarms.forEach(alarm => {
            const card = document.createElement('div');
            card.className = `alarm-card ${alarm.isActive ? '' : 'inactive'}`;

            // Parse time to beautifully render AM/PM
            const [hours24, minutes] = alarm.time.split(':');
            let hours12 = parseInt(hours24);
            const period = hours12 >= 12 ? 'PM' : 'AM';
            hours12 = hours12 % 12;
            hours12 = hours12 ? hours12 : 12;
            const hours12Str = String(hours12).padStart(2, '0');

            // Format days text
            let daysText = '매일';
            if (alarm.days.length > 0) {
                const dayNames = ['일', '월', '화', '수', '목', '금', '토'];
                daysText = alarm.days.map(d => dayNames[d]).join(', ') + '요일 반복';
            }

            card.innerHTML = `
                <div class="alarm-card-header">
                    <div class="alarm-card-time">
                        <span class="alarm-time-text">${hours12Str}:${minutes}</span>
                        <span class="alarm-period-text">${period}</span>
                    </div>
                    <label class="switch">
                        <input type="checkbox" class="toggle-active" data-id="${alarm.id}" ${alarm.isActive ? 'checked' : ''}>
                        <span class="slider"></span>
                    </label>
                </div>
                <div class="alarm-card-body">
                    <div class="alarm-label-text">${alarm.label}</div>
                    <div class="alarm-days-text">${daysText}</div>
                </div>
                <div class="alarm-card-footer">
                    <button class="btn-icon edit-btn" data-id="${alarm.id}">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16">
                            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                            <path d="M18.5 2.5a2.121 2.121 0 1 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                        </svg>
                    </button>
                    <button class="btn-icon delete-btn" data-id="${alarm.id}">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16">
                            <polyline points="3 6 5 6 21 6"></polyline>
                            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                            <line x1="10" y1="11" x2="10" y2="17"></line>
                            <line x1="14" y1="11" x2="14" y2="17"></line>
                        </svg>
                    </button>
                </div>
            `;

            alarmList.appendChild(card);
        });

        // Add event listeners inside dynamic elements
        document.querySelectorAll('.toggle-active').forEach(item => {
            item.addEventListener('change', (e) => {
                const alarmId = e.target.getAttribute('data-id');
                const isChecked = e.target.checked;
                alarms = alarms.map(a => a.id === alarmId ? { ...a, isActive: isChecked } : a);
                saveAlarms();
                renderAlarms();
            });
        });

        document.querySelectorAll('.edit-btn').forEach(item => {
            item.addEventListener('click', (e) => {
                const alarmId = e.currentTarget.getAttribute('data-id');
                openEditModal(alarmId);
            });
        });

        document.querySelectorAll('.delete-btn').forEach(item => {
            item.addEventListener('click', (e) => {
                const alarmId = e.currentTarget.getAttribute('data-id');
                alarms = alarms.filter(a => a.id !== alarmId);
                saveAlarms();
                renderAlarms();
            });
        });
    }

    function openEditModal(alarmId) {
        const alarm = alarms.find(a => a.id === alarmId);
        if (!alarm) return;

        editingAlarmId = alarmId;
        modalTitle.textContent = "알람 편집";
        inputAlarmTime.value = alarm.time;
        inputAlarmLabel.value = alarm.label;
        inputAlarmSound.value = alarm.sound;
        selectedDays = [...alarm.days];
        
        dayButtons.forEach(btn => {
            const dayNum = parseInt(btn.getAttribute('data-day'));
            if (selectedDays.includes(dayNum)) {
                btn.classList.add('active');
            } else {
                btn.classList.remove('active');
            }
        });

        alarmModal.classList.add('active');
        initAudioContext();
    }

    // Checking Alarm Conditions every second
    function checkAlarms(now) {
        const currentHourMin = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
        const currentDayIndex = now.getDay(); // 0=Sun, 1=Mon...
        const currentDateStr = now.toDateString(); // "Fri May 29 2026"

        alarms.forEach(alarm => {
            if (!alarm.isActive) return;

            // 1. Time check
            if (alarm.time === currentHourMin) {
                
                // 2. Day repeat check
                const isMatchingDay = alarm.days.length === 0 || alarm.days.includes(currentDayIndex);
                
                // 3. Preclude duplicate triggers within the same minute
                const isAlreadyTriggeredToday = alarm.lastTriggeredDay === currentDateStr;

                if (isMatchingDay && !isAlreadyTriggeredToday) {
                    alarm.lastTriggeredDay = currentDateStr;
                    saveAlarms();
                    triggerAlarm(alarm);
                }
            }
        });
    }

    function triggerAlarm(alarm) {
        currentActiveAlarm = alarm;

        // Beautify current alarm time
        const [hours24, minutes] = alarm.time.split(':');
        let hours12 = parseInt(hours24);
        const period = hours12 >= 12 ? 'PM' : 'AM';
        hours12 = hours12 % 12;
        hours12 = hours12 ? hours12 : 12;
        const hours12Str = String(hours12).padStart(2, '0');

        triggerCurrentTime.textContent = `${hours12Str}:${minutes} ${period}`;
        triggerAlarmLabel.textContent = alarm.label;
        alarmTriggerOverlay.classList.add('active');

        // Start Sound Loop
        triggerAlarmAudio(alarm.sound);
    }

    // Alarm Action Event Listeners
    btnAlarmDismiss.addEventListener('click', () => {
        stopAlarmAudio();
        alarmTriggerOverlay.classList.remove('active');
        currentActiveAlarm = null;
    });

    btnAlarmSnooze.addEventListener('click', () => {
        if (!currentActiveAlarm) return;
        
        stopAlarmAudio();
        alarmTriggerOverlay.classList.remove('active');

        // Calculate 5 minutes from now
        const now = new Date();
        const snoozeTime = new Date(now.getTime() + 5 * 60 * 1000);
        const snoozeTimeStr = `${String(snoozeTime.getHours()).padStart(2, '0')}:${String(snoozeTime.getMinutes()).padStart(2, '0')}`;

        // Register a temporary snooze alarm
        const snoozeAlarm = {
            id: 'snooze-' + Date.now().toString(),
            time: snoozeTimeStr,
            label: `Snooze: ${currentActiveAlarm.label}`,
            sound: currentActiveAlarm.sound,
            days: [],
            isActive: true,
            lastTriggeredDay: null
        };
        
        alarms.push(snoozeAlarm);
        saveAlarms();
        renderAlarms();

        currentActiveAlarm = null;
    });

    // Render Initial Alarms
    renderAlarms();

    // ==========================================
    // 7. STOPWATCH MODULE
    // ==========================================
    function formatTime(ms) {
        const minutes = String(Math.floor(ms / 60000)).padStart(2, '0');
        const seconds = String(Math.floor((ms % 60000) / 1000)).padStart(2, '0');
        const centiseconds = String(Math.floor((ms % 1000) / 10)).padStart(2, '0');
        return `${minutes}:${seconds}.${centiseconds}`;
    }

    btnSwStart.addEventListener('click', () => {
        initAudioContext();
        if (swInterval) {
            // Pause
            clearInterval(swInterval);
            swInterval = null;
            swElapsedTime += Date.now() - swStartTime;
            btnSwStart.textContent = "시작";
            btnSwStart.className = "btn-primary";
            btnSwLap.disabled = true;
            btnSwReset.disabled = false;
        } else {
            // Start / Resume
            swStartTime = Date.now();
            swInterval = setInterval(() => {
                const totalElapsed = swElapsedTime + (Date.now() - swStartTime);
                swDisplay.textContent = formatTime(totalElapsed);
            }, 10);
            
            btnSwStart.textContent = "일시정지";
            btnSwStart.className = "btn-secondary";
            btnSwLap.disabled = false;
            btnSwReset.disabled = true;
        }
    });

    btnSwLap.addEventListener('click', () => {
        const totalElapsed = swElapsedTime + (Date.now() - swStartTime);
        swLaps.unshift(totalElapsed); // newest first
        
        renderLaps();
    });

    btnSwReset.addEventListener('click', () => {
        clearInterval(swInterval);
        swInterval = null;
        swElapsedTime = 0;
        swLaps = [];
        swDisplay.textContent = "00:00.00";
        
        btnSwStart.textContent = "시작";
        btnSwStart.className = "btn-primary";
        btnSwLap.disabled = true;
        btnSwReset.disabled = true;
        
        lapList.innerHTML = '';
    });

    function renderLaps() {
        lapList.innerHTML = '';
        swLaps.forEach((lap, idx) => {
            const li = document.createElement('li');
            li.className = 'lap-item';
            
            // Calculate interval from previous lap
            let intervalText = '';
            if (idx === swLaps.length - 1) {
                intervalText = formatTime(lap);
            } else {
                intervalText = formatTime(lap - swLaps[idx + 1]);
            }

            li.innerHTML = `
                <span class="lap-num">랩 ${swLaps.length - idx}</span>
                <span class="lap-interval">+${intervalText}</span>
                <span class="lap-time">${formatTime(lap)}</span>
            `;
            lapList.appendChild(li);
        });
    }

    // ==========================================
    // 8. TIMER MODULE
    // ==========================================
    function updateTimerDisplay() {
        const hours = String(Math.floor(timerTimeRemaining / 3600)).padStart(2, '0');
        const minutes = String(Math.floor((timerTimeRemaining % 3600) / 60)).padStart(2, '0');
        const seconds = String(timerTimeRemaining % 60).padStart(2, '0');
        timerDisplay.textContent = `${hours}:${minutes}:${seconds}`;

        // Circular progress
        if (timerTotalDuration > 0) {
            const fraction = timerTimeRemaining / timerTotalDuration;
            const offset = circleCircumference - (fraction * circleCircumference);
            progressCircle.style.strokeDashoffset = offset;
        } else {
            progressCircle.style.strokeDashoffset = circleCircumference;
        }
    }

    btnTimerStart.addEventListener('click', () => {
        initAudioContext();

        if (timerInterval) return; // already running

        if (!isTimerPaused) {
            // Brand new start
            const hoursVal = parseInt(timerHours.value) || 0;
            const minsVal = parseInt(timerMinutes.value) || 0;
            const secsVal = parseInt(timerSeconds.value) || 0;

            timerTotalDuration = (hoursVal * 3600) + (minsVal * 60) + secsVal;
            
            if (timerTotalDuration <= 0) {
                alert('유효한 타이머 시간을 입력해주세요.');
                return;
            }

            timerTimeRemaining = timerTotalDuration;
            timerSetup.style.display = 'none';
        }

        isTimerPaused = false;
        
        btnTimerStart.disabled = true;
        btnTimerPause.disabled = false;
        btnTimerReset.disabled = false;

        updateTimerDisplay();

        timerInterval = setInterval(() => {
            timerTimeRemaining--;
            
            if (timerTimeRemaining <= 0) {
                // Timer Finished
                clearInterval(timerInterval);
                timerInterval = null;
                timerTimeRemaining = 0;
                updateTimerDisplay();
                
                // Play finish alarm sound
                triggerAlarmAudio('alert');
                setTimeout(() => {
                    stopAlarmAudio();
                    alert('타이머가 종료되었습니다!');
                }, 4000);

                resetTimerUI();
            } else {
                updateTimerDisplay();
            }
        }, 1000);
    });

    btnTimerPause.addEventListener('click', () => {
        if (timerInterval) {
            clearInterval(timerInterval);
            timerInterval = null;
            isTimerPaused = true;
            btnTimerStart.disabled = false;
            btnTimerPause.disabled = true;
        }
    });

    btnTimerReset.addEventListener('click', () => {
        clearInterval(timerInterval);
        timerInterval = null;
        isTimerPaused = false;
        timerTotalDuration = 0;
        timerTimeRemaining = 0;
        resetTimerUI();
    });

    function resetTimerUI() {
        timerSetup.style.display = 'flex';
        btnTimerStart.disabled = false;
        btnTimerPause.disabled = true;
        btnTimerReset.disabled = true;
        timerDisplay.textContent = "00:00:00";
        progressCircle.style.strokeDashoffset = circleCircumference;

        // Reset inputs
        timerHours.value = '';
        timerMinutes.value = '';
        timerSeconds.value = '';
    }
});
