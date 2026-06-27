// ============================================
// ڕزگاربوون لە ماڵەکە - FULL GAME
// ============================================

const CONFIG = {
    MOVEMENT_SPEED: 4.5,
    LOOK_SENSITIVITY: 0.004,
    INTERACTION_DISTANCE: 4,
    LEVEL_COUNT: 3
};

const state = {
    scene: null,
    camera: null,
    renderer: null,
    player: {
        position: new THREE.Vector3(1, 0, 1),
        rotation: 0,
        pitch: 0
    },
    inventory: [],
    currentLevel: 1,
    timer: 0,
    timerInterval: null,
    objects: [],
    interactables: [],
    collectedKeys: [],
    doorUnlocked: false,
    gameStarted: false,
    isHost: false,
    roomCode: null,
    socket: null,
    playerId: null,
    nearestInteractable: null,
    clock: new THREE.Clock(),
    isMoving: false,
    moveDir: { x: 0, y: 0 },
    isLooking: false,
    lastTouch: { x: 0, y: 0 },
    hintTimeout: null,
    role: null,
    isBlind: false,
    isDeaf: false,
    isMute: false,
    keys: { w: false, a: false, s: false, d: false },
    selectedRole: null
};

const DOM = {
    loading: document.getElementById('loading-screen'),
    gameUI: document.getElementById('game-ui'),
    menuOverlay: document.getElementById('menu-overlay'),
    mainMenu: document.getElementById('main-menu'),
    roleSelection: document.getElementById('role-selection'),
    howToPlay: document.getElementById('how-to-play-screen'),
    gameOver: document.getElementById('game-over'),
    finalTime: document.getElementById('final-time'),
    
    // Top bar
    levelIndicator: document.getElementById('level-indicator'),
    timer: document.getElementById('timer'),
    keyCount: document.getElementById('key-count'),
    playerRole: document.getElementById('player-role'),
    
    // Blind
    blindOverlay: document.getElementById('blind-overlay'),
    
    // Controls
    joystickBase: document.getElementById('joystick-base'),
    joystickKnob: document.getElementById('joystick-knob'),
    lookArea: document.getElementById('look-area'),
    btnInteract: document.getElementById('btn-interact'),
    btnHint: document.getElementById('btn-hint'),
    btnInventory: document.getElementById('btn-inventory'),
    
    // UI
    interactionPrompt: document.getElementById('interaction-prompt'),
    hintPopup: document.getElementById('hint-popup'),
    hintText: document.getElementById('hint-text'),
    inventoryPanel: document.getElementById('inventory-panel'),
    inventoryItems: document.getElementById('inventory-items'),
    closeInventory: document.getElementById('close-inventory'),
    chatToggle: document.getElementById('chat-toggle'),
    chatPanel: document.getElementById('chat-panel'),
    chatClose: document.getElementById('chat-close'),
    chatMessages: document.getElementById('chat-messages'),
    chatInput: document.getElementById('chat-input'),
    chatSend: document.getElementById('chat-send'),
    
    // Menu buttons
    hostBtn: document.getElementById('host-game'),
    joinBtn: document.getElementById('join-game'),
    howBtn: document.getElementById('how-to-play'),
    backBtn: document.getElementById('back-to-menu'),
    playAgain: document.getElementById('play-again'),
    joinGameBtn: document.getElementById('join-btn'),
    cancelJoin: document.getElementById('cancel-join'),
    joinInput: document.getElementById('join-input'),
    roomCodeInput: document.getElementById('room-code-input'),
    readyBtn: document.getElementById('ready-btn'),
    roleCards: document.querySelectorAll('.role-card')
};

// ========== THREE.JS ==========

function initThreeJS() {
    state.scene = new THREE.Scene();
    state.scene.background = new THREE.Color(0x0a0a12);
    state.scene.fog = new THREE.Fog(0x0a0a12, 12, 25);

    state.camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.1, 100);
    state.camera.position.set(1, 1.6, 1);

    state.renderer = new THREE.WebGLRenderer({ antialias: true });
    state.renderer.setSize(window.innerWidth, window.innerHeight);
    state.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    state.renderer.shadowMap.enabled = true;
    state.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    document.getElementById('game-canvas-container').appendChild(state.renderer.domElement);

    const ambient = new THREE.AmbientLight(0x404060, 0.5);
    state.scene.add(ambient);

    const dirLight = new THREE.DirectionalLight(0xffeedd, 0.7);
    dirLight.position.set(8, 15, 8);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 1024;
    dirLight.shadow.mapSize.height = 1024;
    state.scene.add(dirLight);

    const rimLight = new THREE.DirectionalLight(0x4444ff, 0.15);
    rimLight.position.set(-5, 3, -5);
    state.scene.add(rimLight);

    window.addEventListener('resize', () => {
        state.camera.aspect = window.innerWidth / window.innerHeight;
        state.camera.updateProjectionMatrix();
        state.renderer.setSize(window.innerWidth, window.innerHeight);
    });
}

// ========== LEVEL ==========

function buildLevel(levelNum) {
    state.objects.forEach(obj => {
        state.scene.remove(obj);
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
            if (Array.isArray(obj.material)) obj.material.forEach(m => m.dispose());
            else obj.material.dispose();
        }
    });
    state.objects = [];
    state.interactables = [];

    const roomSize = 12;
    const wallHeight = 3.5;

    // Floor
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x2a2a3a, roughness: 0.9 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(roomSize, roomSize), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(roomSize / 2, 0, roomSize / 2);
    floor.receiveShadow = true;
    state.scene.add(floor);
    state.objects.push(floor);

    // Ceiling
    const ceilMat = new THREE.MeshStandardMaterial({ color: 0x3a3a4a, roughness: 0.8 });
    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(roomSize, roomSize), ceilMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(roomSize / 2, wallHeight, roomSize / 2);
    state.scene.add(ceiling);
    state.objects.push(ceiling);

    // Walls
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x4a4a5a, roughness: 0.7, metalness: 0.1 });
    [
        { pos: [roomSize / 2, wallHeight / 2, 0], rot: 0 },
        { pos: [roomSize / 2, wallHeight / 2, roomSize], rot: 0 },
        { pos: [0, wallHeight / 2, roomSize / 2], rot: Math.PI / 2 },
        { pos: [roomSize, wallHeight / 2, roomSize / 2], rot: Math.PI / 2 }
    ].forEach(w => {
        const wall = new THREE.Mesh(new THREE.PlaneGeometry(roomSize, wallHeight), wallMat);
        wall.position.set(w.pos[0], w.pos[1], w.pos[2]);
        wall.rotation.y = w.rot;
        wall.castShadow = true;
        wall.receiveShadow = true;
        state.scene.add(wall);
        state.objects.push(wall);
    });

    // Door
    const doorMat = new THREE.MeshStandardMaterial({ color: 0x8B4513, roughness: 0.5 });
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.5, 1.2), doorMat);
    door.position.set(roomSize - 0.05, 1.25, roomSize / 2);
    door.castShadow = true;
    state.scene.add(door);
    state.objects.push(door);

    // Door Frame
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x5a3a1a, roughness: 0.6 });
    [
        { pos: [roomSize - 0.05, 2.8, roomSize / 2], size: [0.15, 0.15, 1.5] },
        { pos: [roomSize - 0.05, 1.3, roomSize / 2 - 0.75], size: [0.15, 2.7, 0.1] },
        { pos: [roomSize - 0.05, 1.3, roomSize / 2 + 0.75], size: [0.15, 2.7, 0.1] }
    ].forEach(f => {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(...f.size), frameMat);
        mesh.position.set(f.pos[0], f.pos[1], f.pos[2]);
        state.scene.add(mesh);
        state.objects.push(mesh);
    });

    // Lock on door
    const lockMat = new THREE.MeshStandardMaterial({
        color: 0x888888,
        metalness: 0.9,
        roughness: 0.2,
        emissive: 0xff0000,
        emissiveIntensity: 0.15
    });
    const lock = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.3, 0.3), lockMat);
    lock.position.set(roomSize - 0.1, 1.3, roomSize / 2 + 0.4);
    lock.userData = { 
        isInteractable: true, 
        type: 'lock', 
        level: levelNum, 
        description: '🚪 دەرگا - پێویستی بە کلیلە' 
    };
    state.scene.add(lock);
    state.objects.push(lock);
    state.interactables.push(lock);

    // Key (sparkling)
    const keyMat = new THREE.MeshStandardMaterial({
        color: 0xffd700,
        metalness: 0.9,
        roughness: 0.1,
        emissive: 0xffd700,
        emissiveIntensity: 0.5
    });
    const key = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.2, 8), keyMat);
    const positions = [
        { x: 2.5, z: 2.5 },
        { x: 8, z: 3 },
        { x: 5, z: 9 }
    ];
    const pos = positions[Math.min(levelNum - 1, positions.length - 1)];
    key.position.set(pos.x, 0.15, pos.z);
    key.rotation.z = Math.PI / 2;
    key.userData = { 
        isInteractable: true, 
        type: 'key', 
        level: levelNum, 
        keyId: `key_${levelNum}`, 
        description: '🔑 کلیلێکی زەرد!', 
        pickupMessage: '✅ کلیلی ئاستەکەت هەڵگرت!' 
    };
    state.scene.add(key);
    state.objects.push(key);
    state.interactables.push(key);

    // Table
    const tableMat = new THREE.MeshStandardMaterial({ color: 0x3a2a1a, roughness: 0.8 });
    const table = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.1, 1), tableMat);
    table.position.set(3, 0.8, 3);
    table.castShadow = true;
    state.scene.add(table);
    state.objects.push(table);

    // Table Legs
    const legMat = new THREE.MeshStandardMaterial({ color: 0x3a2a1a });
    for (let i = 0; i < 4; i++) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.75, 6), legMat);
        leg.position.set(3 + (i < 2 ? -0.6 : 0.6), 0.4, 3 + (i % 2 === 0 ? -0.4 : 0.4));
        state.scene.add(leg);
        state.objects.push(leg);
    }

    // Glow Orb
    const orbMat = new THREE.MeshStandardMaterial({
        color: 0xe94560,
        emissive: 0xe94560,
        emissiveIntensity: 0.4,
        transparent: true,
        opacity: 0.25
    });
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 16), orbMat);
    orb.position.set(6, 0.4, 6);
    state.scene.add(orb);
    state.objects.push(orb);

    // Wall Note
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#1a1a1a';
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = '#d4a574';
    ctx.font = 'bold 28px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('🔑 بدۆزەوە 🚪 بکەرەوە', 128, 75);
    const noteMat = new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(canvas) });
    const note = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.35), noteMat);
    note.position.set(2, 1.8, 0.01);
    state.scene.add(note);
    state.objects.push(note);

    // Reset
    state.player.position.set(1, 0, 1);
    state.player.rotation = 0;
    state.player.pitch = 0;
    state.collectedKeys = [];
    state.doorUnlocked = false;
    state.inventory = [];
    updateInventoryUI();
    updateKeyCount();
}

// ========== INTERACTION ==========

function getNearestInteractable() {
    const rc = new THREE.Raycaster();
    rc.setFromCamera(new THREE.Vector2(0, 0), state.camera);
    const hits = rc.intersectObjects(state.interactables);
    if (hits.length > 0) {
        const obj = hits[0].object;
        if (obj.position.distanceTo(state.camera.position) < CONFIG.INTERACTION_DISTANCE) {
            state.nearestInteractable = obj;
            DOM.interactionPrompt.classList.remove('hidden');
            return obj;
        }
    }
    state.nearestInteractable = null;
    DOM.interactionPrompt.classList.add('hidden');
    return null;
}

function interact() {
    const obj = state.nearestInteractable;
    if (!obj) return;
    const data = obj.userData;

    if (data.type === 'key') {
        state.inventory.push(`🔑 کلیلی ئاست ${data.level}`);
        state.collectedKeys.push(data.keyId);
        state.scene.remove(obj);
        const idx = state.interactables.indexOf(obj);
        if (idx > -1) state.interactables.splice(idx, 1);
        addChatMessage('سیستەم', data.pickupMessage, 'system');
        updateInventoryUI();
        updateKeyCount();
        showHint('🔑 کلیلی ئاستەکەت هەڵگرت!');
        if (state.socket) state.socket.emit('item_collected', { 
            room: state.roomCode, 
            itemId: data.keyId,
            level: state.currentLevel 
        });
    } else if (data.type === 'lock') {
        if (state.doorUnlocked) {
            if (state.currentLevel < CONFIG.LEVEL_COUNT) {
                state.currentLevel++;
                DOM.levelIndicator.textContent = `🏠 ئاست: ${state.currentLevel}`;
                buildLevel(state.currentLevel);
                addChatMessage('سیستەم', `🔄 چوویت بۆ ئاستی ${state.currentLevel}!`, 'system');
                showHint(`🎯 ئاستی ${state.currentLevel}!`);
                if (state.socket) state.socket.emit('level_change', { 
                    room: state.roomCode, 
                    level: state.currentLevel 
                });
            } else {
                gameWin();
            }
            return;
        }
        if (state.collectedKeys.length > 0) {
            state.doorUnlocked = true;
            obj.material.color.setHex(0x00ff00);
            obj.material.emissive = new THREE.Color(0x00ff00);
            obj.material.emissiveIntensity = 0.4;
            addChatMessage('سیستەم', '🎉 دەرگاکە کرایەوە! 🔓 دابگرە بۆ ئاستی داهاتوو', 'system');
            showHint('🎉 دەرگا کرایەوە!');
            if (state.socket) state.socket.emit('door_unlocked', { 
                room: state.roomCode, 
                level: state.currentLevel 
            });
        } else {
            showHint('🚫 هێشتا کلیلی نییە!');
            addChatMessage('سیستەم', 'پێویستە سەرەتا کلیلێک بدۆزیتەوە!', 'system');
        }
    }
}

// ========== UI ==========

function updateInventoryUI() {
    DOM.inventoryItems.innerHTML = '';
    if (state.inventory.length === 0) {
        DOM.inventoryItems.innerHTML = '<p style="color:#666;font-size:13px;">هیچ شتێک نییە</p>';
        return;
    }
    state.inventory.forEach(item => {
        const el = document.createElement('span');
        el.className = 'inv-item';
        el.textContent = item;
        DOM.inventoryItems.appendChild(el);
    });
}

function updateKeyCount() {
    DOM.keyCount.textContent = `🔑 ${state.collectedKeys.length}`;
}

function showHint(text) {
    DOM.hintText.textContent = text;
    DOM.hintPopup.classList.remove('hidden');
    clearTimeout(state.hintTimeout);
    state.hintTimeout = setTimeout(() => DOM.hintPopup.classList.add('hidden'), 3000);
}

function addChatMessage(sender, msg, type) {
    const div = document.createElement('div');
    div.className = `msg ${type || 'normal'}`;
    div.innerHTML = type === 'system' ? `📌 ${msg}` : `<strong>${sender}:</strong> ${msg}`;
    DOM.chatMessages.appendChild(div);
    DOM.chatMessages.scrollTop = DOM.chatMessages.scrollHeight;
}

// ========== ROLE SYSTEM ==========

function applyRole(role) {
    state.role = role;
    state.isBlind = (role === 'blind');
    state.isDeaf = (role === 'deaf');
    state.isMute = (role === 'mute');

    // Update UI
    DOM.playerRole.classList.add('visible');
    const roleNames = { blind: '🦯 کوێر', deaf: '🧏 کەڕ', mute: '🤐 لال' };
    DOM.playerRole.textContent = roleNames[role] || '';

    // Apply role constraints
    if (state.isBlind) {
        DOM.blindOverlay.classList.remove('hidden');
        // Disable visual rendering for blind player
        if (state.renderer) {
            state.renderer.domElement.style.opacity = '0.3';
        }
        // Blind can still use chat
        DOM.chatInput.disabled = false;
        DOM.chatSend.disabled = false;
        addChatMessage('سیستەم', '🦯 تۆ کوێری - هاوکارەکانت ڕێنمایی کەن', 'system');
        showHint('🦯 تۆ کوێری - پێویستیت بە ڕێنمایی هەیە');
    }

    if (state.isDeaf) {
        // Deaf can't hear - no audio anyway, just visual
        DOM.chatInput.disabled = false;
        DOM.chatSend.disabled = false;
        addChatMessage('سیستەم', '🧏 تۆ کەڕی - دەتوانیت ببینیت و چات بکەیت', 'system');
        showHint('🧏 تۆ کەڕی - چات بەکاربێنە');
    }

    if (state.isMute) {
        // Mute can't type in chat
        DOM.chatInput.disabled = true;
        DOM.chatSend.disabled = true;
        addChatMessage('سیستەم', '🤐 تۆ لالی - ناتوانیت قسە بکەیت بەڵام دەبینیت', 'system');
        showHint('🤐 تۆ لالی - بە جوڵە ڕێنمایی هاوکارەکان بکە');
    }

    // Broadcast role to others
    if (state.socket && state.roomCode) {
        state.socket.emit('select_role', { 
            room: state.roomCode, 
            role: role 
        });
    }
}

// ========== TIMER ==========

function startTimer() {
    state.timer = 0;
    clearInterval(state.timerInterval);
    state.timerInterval = setInterval(() => {
        state.timer++;
        const m = Math.floor(state.timer / 60);
        const s = state.timer % 60;
        DOM.timer.textContent = `⏱ ${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }, 1000);
}

function gameWin() {
    clearInterval(state.timerInterval);
    state.gameStarted = false;
    DOM.gameUI.classList.remove('active');
    DOM.menuOverlay.style.display = 'flex';
    DOM.gameOver.classList.remove('hidden');
    const m = Math.floor(state.timer / 60);
    const s = state.timer % 60;
    DOM.finalTime.textContent = `⏱ ${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    if (state.socket) state.socket.emit('game_won', { 
        room: state.roomCode, 
        time: state.timer 
    });
}

// ========== MOBILE CONTROLS ==========

function setupMobileControls() {
    let joystickActive = false;
    const joystickCenter = { x: 0, y: 0 };
    const maxDist = 35;

    DOM.joystickBase.addEventListener('touchstart', e => {
        e.preventDefault();
        const t = e.touches[0];
        const r = DOM.joystickBase.getBoundingClientRect();
        joystickCenter.x = r.left + r.width / 2;
        joystickCenter.y = r.top + r.height / 2;
        joystickActive = true;
        handleJoystick(t.clientX, t.clientY);
    });
    DOM.joystickBase.addEventListener('touchmove', e => {
        e.preventDefault();
        if (!joystickActive) return;
        handleJoystick(e.touches[0].clientX, e.touches[0].clientY);
    });
    DOM.joystickBase.addEventListener('touchend', e => {
        e.preventDefault();
        joystickActive = false;
        state.isMoving = false;
        state.moveDir.x = 0;
        state.moveDir.y = 0;
        DOM.joystickKnob.style.transform = 'translate(0, 0)';
    });

    function handleJoystick(cx, cy) {
        const dx = cx - joystickCenter.x;
        const dy = cy - joystickCenter.y;
        const dist = Math.min(Math.sqrt(dx * dx + dy * dy), maxDist);
        const angle = Math.atan2(dy, dx);
        DOM.joystickKnob.style.transform = `translate(${Math.cos(angle) * dist}px, ${Math.sin(angle) * dist}px)`;
        state.isMoving = dist > 10;
        if (state.isMoving) {
            const i = dist / maxDist;
            state.moveDir.x = Math.cos(angle) * i;
            state.moveDir.y = Math.sin(angle) * i;
        } else {
            state.moveDir.x = 0;
            state.moveDir.y = 0;
        }
    }

    // Look
    DOM.lookArea.addEventListener('touchstart', e => {
        e.preventDefault();
        const t = e.touches[0];
        state.isLooking = true;
        state.lastTouch.x = t.clientX;
        state.lastTouch.y = t.clientY;
    });
    DOM.lookArea.addEventListener('touchmove', e => {
        e.preventDefault();
        if (!state.isLooking) return;
        const t = e.touches[0];
        const dx = t.clientX - state.lastTouch.x;
        const dy = t.clientY - state.lastTouch.y;
        state.player.rotation -= dx * CONFIG.LOOK_SENSITIVITY;
        state.player.pitch -= dy * CONFIG.LOOK_SENSITIVITY;
        state.player.pitch = Math.max(-Math.PI / 3, Math.min(Math.PI / 3, state.player.pitch));
        state.lastTouch.x = t.clientX;
        state.lastTouch.y = t.clientY;
    });
    DOM.lookArea.addEventListener('touchend', e => { e.preventDefault(); state.isLooking = false; });

    // Buttons
    DOM.btnInteract.addEventListener('touchstart', e => { e.preventDefault(); interact(); });
    DOM.btnHint.addEventListener('touchstart', e => { 
        e.preventDefault(); 
        if (state.isMute) {
            showHint('🤐 ناتوانیت قسە بکەیت - بە جوڵە ڕێنمایی بکە');
        } else {
            showHint('💡 شتی زەردی بریقەدار بدۆزەوە!');
        }
    });
    DOM.btnInventory.addEventListener('touchstart', e => { e.preventDefault(); DOM.inventoryPanel.classList.toggle('hidden'); });
    DOM.closeInventory.addEventListener('touchstart', e => { e.preventDefault(); DOM.inventoryPanel.classList.add('hidden'); });

    // Chat
    DOM.chatToggle.addEventListener('touchstart', e => { 
        e.preventDefault(); 
        if (state.isMute) {
            showHint('🤐 ناتوانیت چات بکەیت - ئاماژە بە شتەکان بکە');
            return;
        }
        DOM.chatPanel.classList.toggle('hidden'); 
        if (!DOM.chatPanel.classList.contains('hidden')) {
            setTimeout(() => DOM.chatInput.focus(), 300);
        }
    });
    DOM.chatClose.addEventListener('touchstart', e => { e.preventDefault(); DOM.chatPanel.classList.add('hidden'); });
    DOM.chatSend.addEventListener('touchstart', e => { e.preventDefault(); sendChat(); });
    DOM.chatInput.addEventListener('keydown', e => { if (e.key === 'Enter') sendChat(); });
}

function sendChat() {
    if (state.isMute) {if (state.isMute) {
        showHint('🤐 تۆ لالی - ناتوانیت چات بکەیت');
        return;
    }
    const msg = DOM.chatInput.value.trim();
    if (!msg) return;
    addChatMessage('تۆ', msg);
    if (state.socket && state.roomCode) {
        state.socket.emit('chat_message', { 
            room: state.roomCode, 
            message: msg, 
            name: 'یاریکەر', 
            sender: state.playerId 
        });
    }
    DOM.chatInput.value = '';
}

// ========== KEYBOARD (DESKTOP) ==========

function setupKeyboard() {
    document.addEventListener('keydown', e => {
        const k = e.key.toLowerCase();
        state.keys[k] = true;
        if (k === 'e' && state.gameStarted) interact();
        if (k === 'h' && state.gameStarted) showHint('💡 شتی بریقەدار بدۆزەوە!');
        if (k === 'i') DOM.inventoryPanel.classList.toggle('hidden');
        if (k === 'c' && !state.isMute) DOM.chatPanel.classList.toggle('hidden');
    });
    document.addEventListener('keyup', e => { state.keys[e.key.toLowerCase()] = false; });
    
    document.addEventListener('mousemove', e => {
        if (!document.pointerLockElement || !state.gameStarted) return;
        state.player.rotation -= e.movementX * 0.002;
        state.player.pitch -= e.movementY * 0.002;
        state.player.pitch = Math.max(-Math.PI/3, Math.min(Math.PI/3, state.player.pitch));
    });
    
    document.addEventListener('click', () => {
        if (state.gameStarted && !document.pointerLockElement && !state.isBlind) {
            state.renderer?.domElement?.requestPointerLock();
        }
    });
}

// ========== PLAYER UPDATE ==========

function updatePlayer(delta) {
    if (!state.gameStarted) return;

    state.camera.rotation.order = 'YXZ';
    state.camera.rotation.y = state.player.rotation;
    state.camera.rotation.x = state.player.pitch;

    if (state.isMoving) {
        const f = new THREE.Vector3(-Math.sin(state.player.rotation), 0, -Math.cos(state.player.rotation));
        const r = new THREE.Vector3(f.z, 0, -f.x);
        state.player.position.x += (f.x * state.moveDir.y + r.x * state.moveDir.x) * CONFIG.MOVEMENT_SPEED * delta;
        state.player.position.z += (f.z * state.moveDir.y + r.z * state.moveDir.x) * CONFIG.MOVEMENT_SPEED * delta;
    }

    if (state.keys.w) {
        const f = new THREE.Vector3(-Math.sin(state.player.rotation), 0, -Math.cos(state.player.rotation));
        state.player.position.x += f.x * CONFIG.MOVEMENT_SPEED * delta;
        state.player.position.z += f.z * CONFIG.MOVEMENT_SPEED * delta;
    }
    if (state.keys.s) {
        const f = new THREE.Vector3(-Math.sin(state.player.rotation), 0, -Math.cos(state.player.rotation));
        state.player.position.x -= f.x * CONFIG.MOVEMENT_SPEED * delta;
        state.player.position.z -= f.z * CONFIG.MOVEMENT_SPEED * delta;
    }

    state.player.position.x = Math.max(0.3, Math.min(11.7, state.player.position.x));
    state.player.position.z = Math.max(0.3, Math.min(11.7, state.player.position.z));
    state.camera.position.copy(state.player.position);
    state.camera.position.y += 1.6;
}

// ========== SOCKET ==========

function initSocket() {
    state.socket = io();
    
    state.socket.on('connect', () => { 
        state.playerId = state.socket.id; 
        console.log('✅ پەیوەست بوو'); 
    });

    state.socket.on('room_created', d => {
        state.roomCode = d.roomCode;
        state.isHost = true;
        alert(`🎮 کۆدی ژوورەکە: ${d.roomCode}\nبە هاوڕێکانت بڵێ`);
        DOM.mainMenu.classList.add('hidden');
        DOM.roleSelection.classList.remove('hidden');
        setupRoleSelection();
    });

    state.socket.on('room_joined', d => {
        state.roomCode = d.roomCode;
        alert('✅ پەیوەست بوویت!');
        DOM.mainMenu.classList.add('hidden');
        DOM.roleSelection.classList.remove('hidden');
        setupRoleSelection();
    });

    state.socket.on('join_error', d => alert(d.message));

    state.socket.on('role_assigned', d => {
        applyRole(d.role);
    });

    state.socket.on('game_start', d => {
        DOM.roleSelection.classList.add('hidden');
        DOM.menuOverlay.style.display = 'none';
        startGame();
    });

    state.socket.on('chat_message', d => {
        if (d.sender !== state.playerId) addChatMessage(d.name, d.message);
    });

    state.socket.on('item_collected', d => {
        if (d.playerId !== state.playerId) {
            addChatMessage('سیستەم', 'یاریکەرێکی تر کلیلی هەڵگرت', 'system');
        }
    });

    state.socket.on('door_unlocked', d => {
        if (d.playerId !== state.playerId) {
            state.doorUnlocked = true;
            addChatMessage('سیستەم', '🎉 یاریکەرێکی تر دەرگای کردەوە!', 'system');
        }
    });

    state.socket.on('level_change', d => {
        if (d.level > state.currentLevel && d.playerId !== state.playerId) {
            state.currentLevel = d.level;
            DOM.levelIndicator.textContent = `🏠 ئاست: ${state.currentLevel}`;
            buildLevel(state.currentLevel);
            addChatMessage('سیستەم', `🔄 چوون بۆ ئاستی ${state.currentLevel}`, 'system');
        }
    });

    state.socket.on('game_won', () => gameWin());
    state.socket.on('player_disconnected', d => {
        addChatMessage('سیستەم', 'یاریکەرێک جێی هێشت', 'system');
    });
}

// ========== ROLE SELECTION UI ==========

function setupRoleSelection() {
    DOM.roleCards.forEach(card => {
        card.addEventListener('click', () => {
            DOM.roleCards.forEach(c => c.classList.remove('selected'));
            card.classList.add('selected');
            state.selectedRole = card.dataset.role;
            DOM.readyBtn.classList.remove('hidden');
        });
    });

    DOM.readyBtn.addEventListener('click', () => {
        if (!state.selectedRole) {
            alert('تکایە ڕۆڵێک هەڵبژێرە');
            return;
        }
        
        if (state.isHost) {
            // Host starts game immediately
            state.socket.emit('start_game', { 
                room: state.roomCode, 
                hostRole: state.selectedRole 
            });
        } else {
            // Send role to server
            state.socket.emit('select_role', { 
                room: state.roomCode, 
                role: state.selectedRole 
            });
            DOM.readyBtn.textContent = '⏳ چاوەڕوانی...';
            DOM.readyBtn.disabled = true;
        }
    });
}

// ========== START GAME ==========

function startGame() {
    DOM.menuOverlay.style.display = 'none';
    DOM.gameUI.classList.add('active');
    DOM.loading.classList.add('hidden');
    state.gameStarted = true;
    state.currentLevel = 1;
    DOM.levelIndicator.textContent = '🏠 ئاست: ١';
    buildLevel(1);
    startTimer();
    addChatMessage('سیستەم', '🎮 یاری دەستی پێکرد!', 'system');
    
    if (state.isBlind) {
        showHint('🦯 تۆ کوێری - هاوکارەکانت ڕێنمایی کەن');
    } else if (state.isDeaf) {
        showHint('🧏 تۆ کەڕی - چات بەکاربێنە');
    } else if (state.isMute) {
        showHint('🤐 تۆ لالی - بە جوڵە ڕێنمایی بکە');
    } else {
        showHint('🔑 کلیلی زەرد بدۆزەوە!');
    }
}

// ========== MENU EVENTS ==========

function setupMenuEvents() {
    DOM.hostBtn.addEventListener('click', () => {
        if (!state.socket) initSocket();
        state.socket.emit('create_room', { name: 'یاریکەر_' + Math.floor(Math.random() * 9999) });
    });

    DOM.joinBtn.addEventListener('click', () => {
        DOM.joinInput.classList.remove('hidden');
    });

    DOM.cancelJoin.addEventListener('click', () => {
        DOM.joinInput.classList.add('hidden');
    });

    DOM.joinGameBtn.addEventListener('click', () => {
        const code = DOM.roomCodeInput.value.trim().toUpperCase();
        if (code.length < 4) { alert('کۆدێکی ڕاست بنووسە'); return; }
        if (!state.socket) initSocket();
        state.socket.emit('join_room', { roomCode: code, name: 'یاریکەر_' + Math.floor(Math.random() * 9999) });
    });

    DOM.howBtn.addEventListener('click', () => {
        DOM.mainMenu.classList.add('hidden');
        DOM.howToPlay.classList.remove('hidden');
    });

    DOM.backBtn.addEventListener('click', () => {
        DOM.howToPlay.classList.add('hidden');
        DOM.mainMenu.classList.remove('hidden');
    });

    DOM.playAgain.addEventListener('click', () => location.reload());
}

// ========== GAME LOOP ==========

function gameLoop() {
    requestAnimationFrame(gameLoop);
    const delta = state.clock.getDelta();
    if (state.gameStarted) {
        updatePlayer(delta);
        if (!state.isBlind) getNearestInteractable();
    }
    if (state.renderer && state.scene && state.camera) {
        state.renderer.render(state.scene, state.camera);
    }
}

// ========== INIT ==========

function init() {
    console.log('🚀 ڕزگاربوون لە ماڵەکە');
    initThreeJS();
    setupMobileControls();
    setupKeyboard();
    setupMenuEvents();
    initSocket();
    gameLoop();
    setTimeout(() => DOM.loading.classList.add('hidden'), 1500);
}

document.addEventListener('DOMContentLoaded', init);