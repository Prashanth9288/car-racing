import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import './styles/main.css';

export default function App() {
  const mountRef = useRef(null);
  const sceneRef = useRef(null);
  const rendererRef = useRef(null);
  const cameraRef = useRef(null);
  const frameRef = useRef(null);

  // Game state
  const [speed, setSpeed] = useState(0);
  const [lap, setLap] = useState(1);
  const [position, setPosition] = useState(1);
  const [time, setTime] = useState(0);
  const [nitro, setNitro] = useState(100);
  const [raceStarted, setRaceStarted] = useState(false);
  const [gamePaused, setGamePaused] = useState(false);
  const [gameFinished, setGameFinished] = useState(false);
  const [raceResult, setRaceResult] = useState('');
  const [debugInfo, setDebugInfo] = useState('Click START RACE and use W A S D keys');
  const [hornPlaying, setHornPlaying] = useState(false);
  
  // Countdown state
  const [countdown, setCountdown] = useState(0);
  const [raceReady, setRaceReady] = useState(false);

  // Level and checkpoint state
  const [currentLevel, setCurrentLevel] = useState(1);
  const [checkpointsPassed, setCheckpointsPassed] = useState(0);
  const [totalCheckpoints, setTotalCheckpoints] = useState(3);
  const [showLevelUp, setShowLevelUp] = useState(false);
  const [levelUpMessage, setLevelUpMessage] = useState('');
  const [showLevelBadge, setShowLevelBadge] = useState(false);
  const [levelBadgeMessage, setLevelBadgeMessage] = useState('');

  // Audio
  const hornSoundRef = useRef(null);

  // Cars
  const playerCarRef = useRef(null);
  const opponentCarsRef = useRef([]);

  // Track segments and checkpoints
  const trackSegmentsRef = useRef([]);
  const roadMarkingsRef = useRef([]);
  const checkpointFlagsRef = useRef([]);
  const obstaclesRef = useRef([]);
  const crossroadsRef = useRef([]);

  // Controls
  const controlsRef = useRef({
    accelerate: false,
    brake: false,
    left: false,
    right: false,
    nitro: false
  });

  // Car states with better physics for curved roads
  const carStates = useRef({
    player: {
      position: new THREE.Vector3(0, 0.5, 0),
      rotation: 0,
      velocity: 0,
      maxSpeed: 2.5,
      acceleration: 0.08,
      brakePower: 0.15,
      turnSpeed: 0.08,
      nitroPower: 0.25,
      canMove: false,
      lane: 0,
      completedLaps: 0,
      currentCheckpoint: 0,
      name: "PLAYER",
      driftFactor: 0.95 // For curved road handling
    },
    opponents: [
      { 
        position: new THREE.Vector3(-3, 0.5, 0),
        velocity: 0,
        lane: -3,
        canMove: false,
        targetVelocity: 1.5,
        completedLaps: 0,
        currentCheckpoint: 0,
        name: "RED BULL",
        curveOffset: 0
      },
      { 
        position: new THREE.Vector3(3, 0.5, 0),
        velocity: 0,
        lane: 3,
        canMove: false,
        targetVelocity: 1.6,
        completedLaps: 0,
        currentCheckpoint: 0,
        name: "FERRARI",
        curveOffset: 0
      },
      { 
        position: new THREE.Vector3(-6, 0.5, 0),
        velocity: 0,
        lane: -6,
        canMove: false,
        targetVelocity: 1.7,
        completedLaps: 0,
        currentCheckpoint: 0,
        name: "MERCEDES",
        curveOffset: 0
      }
    ]
  });

  // Initialize horn sound
  useEffect(() => {
    // Create horn sound
    try {
      const audioContext = new (window.AudioContext || window.webkitAudioContext)();
      hornSoundRef.current = audioContext;
    } catch (error) {
      console.log('Audio context not supported');
    }
  }, []);

  // Play horn sound function
  const playHornSound = () => {
    if (hornPlaying || gamePaused || gameFinished || !raceReady) return;

    setHornPlaying(true);
    setDebugInfo('HORN SOUND! 📢');

    try {
      if (hornSoundRef.current) {
        const oscillator = hornSoundRef.current.createOscillator();
        const gainNode = hornSoundRef.current.createGain();

        oscillator.connect(gainNode);
        gainNode.connect(hornSoundRef.current.destination);

        // Realistic car horn sound
        oscillator.type = 'square';
        oscillator.frequency.setValueAtTime(200, hornSoundRef.current.currentTime);
        oscillator.frequency.setValueAtTime(300, hornSoundRef.current.currentTime + 0.1);
        oscillator.frequency.setValueAtTime(200, hornSoundRef.current.currentTime + 0.2);

        gainNode.gain.setValueAtTime(0.3, hornSoundRef.current.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, hornSoundRef.current.currentTime + 0.5);

        oscillator.start(hornSoundRef.current.currentTime);
        oscillator.stop(hornSoundRef.current.currentTime + 0.5);
      }
    } catch (error) {
      // Fallback: just log the horn sound
      console.log('HORN SOUND: BEEP BEEP!');
    }

    setTimeout(() => {
      setHornPlaying(false);
      if (!gameFinished && raceStarted && raceReady) {
        setDebugInfo('Use W A S D or Arrow keys to drive');
      }
    }, 1000);
  };

  // Show level badge temporarily
  const showLevelBadgeMessage = (message) => {
    setLevelBadgeMessage(message);
    setShowLevelBadge(true);
    
    setTimeout(() => {
      setShowLevelBadge(false);
    }, 4000);
  };

  // Show level up message temporarily
  const showTemporaryLevelUp = (message) => {
    setLevelUpMessage(message);
    setShowLevelUp(true);
    setDebugInfo(message);
    
    setTimeout(() => {
      setShowLevelUp(false);
      if (!gameFinished && raceStarted && raceReady) {
        setDebugInfo('Use W A S D or Arrow keys to drive');
      }
    }, 3000);
  };

  // Create curved road segment
  const createCurvedRoadSegment = (scene, zPosition, curveRadius, curveAngle) => {
    const segmentGroup = new THREE.Group();
    
    // Create curved road geometry
    const curve = new THREE.ArcCurve(
      0, 0, // center x, y
      curveRadius, // radius
      0, curveAngle, // start angle, end angle
      false // clockwise
    );

    const points = curve.getPoints(50);
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    
    // Extrude the curve to create a road
    const roadShape = new THREE.Shape();
    roadShape.moveTo(-4, 0);
    roadShape.lineTo(4, 0);
    roadShape.lineTo(4, 1);
    roadShape.lineTo(-4, 1);
    roadShape.lineTo(-4, 0);

    const extrudeSettings = {
      steps: 50,
      depth: 0.1,
      bevelEnabled: false
    };

    const roadGeometry = new THREE.ExtrudeGeometry(roadShape, extrudeSettings);
    roadGeometry.rotateX(-Math.PI / 2);
    
    const roadMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x333333,
      roughness: 0.7,
      metalness: 0.3
    });

    const road = new THREE.Mesh(roadGeometry, roadMaterial);
    road.position.z = zPosition;
    road.receiveShadow = true;
    segmentGroup.add(road);

    // Add road markings for curved road
    for (let i = 0; i < points.length - 1; i += 5) {
      const markingGeometry = new THREE.PlaneGeometry(0.5, 0.2);
      const markingMaterial = new THREE.MeshStandardMaterial({ 
        color: 0xffffff,
        emissive: 0x444444
      });
      const marking = new THREE.Mesh(markingGeometry, markingMaterial);
      
      const point = points[i];
      const nextPoint = points[i + 1];
      const angle = Math.atan2(nextPoint.y - point.y, nextPoint.x - point.x);
      
      marking.position.set(point.x, 0.11, point.y + zPosition);
      marking.rotation.x = -Math.PI / 2;
      marking.rotation.z = -angle;
      
      scene.add(marking);
    }

    scene.add(segmentGroup);
    return segmentGroup;
  };

  // Create crossroads
  const createCrossroad = (scene, zPosition) => {
    const crossroadGroup = new THREE.Group();

    // Main crossing road
    const crossGeometry = new THREE.PlaneGeometry(40, 20);
    const crossMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x555555,
      roughness: 0.8,
      metalness: 0.2
    });
    const crossroad = new THREE.Mesh(crossGeometry, crossMaterial);
    crossroad.rotation.x = -Math.PI / 2;
    crossroad.position.y = 0.05;
    crossroad.position.z = zPosition;
    crossroad.receiveShadow = true;
    crossroadGroup.add(crossroad);

    // Crossroad markings
    const lineGeometry = new THREE.PlaneGeometry(15, 0.5);
    const lineMaterial = new THREE.MeshStandardMaterial({ 
      color: 0xffff00,
      emissive: 0x444400
    });
    
    const horizontalLine = new THREE.Mesh(lineGeometry, lineMaterial);
    horizontalLine.rotation.x = -Math.PI / 2;
    horizontalLine.position.set(0, 0.06, zPosition);
    crossroadGroup.add(horizontalLine);

    const verticalLine = new THREE.Mesh(lineGeometry, lineMaterial);
    verticalLine.rotation.x = -Math.PI / 2;
    verticalLine.rotation.z = Math.PI / 2;
    verticalLine.position.set(0, 0.06, zPosition);
    crossroadGroup.add(verticalLine);

    // Traffic signs
    const signGeometry = new THREE.BoxGeometry(0.5, 2, 0.1);
    const signMaterial = new THREE.MeshStandardMaterial({ color: 0xff0000 });
    
    const signs = [
      { x: -12, z: zPosition - 8, rotation: 0 },
      { x: 12, z: zPosition + 8, rotation: Math.PI },
      { x: -8, z: zPosition + 12, rotation: Math.PI / 2 },
      { x: 8, z: zPosition - 12, rotation: -Math.PI / 2 }
    ];

    signs.forEach(sign => {
      const signMesh = new THREE.Mesh(signGeometry, signMaterial);
      signMesh.position.set(sign.x, 1, sign.z);
      signMesh.rotation.y = sign.rotation;
      crossroadGroup.add(signMesh);
    });

    scene.add(crossroadGroup);
    return crossroadGroup;
  };

  // Create checkpoint flags
  const createCheckpointFlag = (x, z, checkpointNumber) => {
    const flagGroup = new THREE.Group();

    // Flag pole
    const poleGeometry = new THREE.CylinderGeometry(0.05, 0.05, 3, 8);
    const poleMaterial = new THREE.MeshStandardMaterial({ color: 0x888888 });
    const pole = new THREE.Mesh(poleGeometry, poleMaterial);
    pole.position.y = 1.5;
    flagGroup.add(pole);

    // Flag
    const flagColors = [0xff0000, 0x00ff00, 0x0000ff, 0xffff00, 0xff00ff];
    const flagColor = flagColors[checkpointNumber % flagColors.length];
    
    const flagGeometry = new THREE.PlaneGeometry(1, 0.8);
    const flagMaterial = new THREE.MeshStandardMaterial({ 
      color: flagColor,
      side: THREE.DoubleSide
    });
    const flag = new THREE.Mesh(flagGeometry, flagMaterial);
    flag.position.set(0.5, 2.2, 0);
    flag.rotation.y = Math.PI / 2;
    flagGroup.add(flag);

    flagGroup.position.set(x, 0, z);
    
    return flagGroup;
  };

  // Create obstacles
  const createObstacle = (x, z, type = 'barrel') => {
    const obstacleGroup = new THREE.Group();

    if (type === 'barrel') {
      const barrelGeometry = new THREE.CylinderGeometry(0.8, 0.8, 1.2, 16);
      const barrelMaterial = new THREE.MeshStandardMaterial({ 
        color: 0x8B4513,
        roughness: 0.7
      });
      const barrel = new THREE.Mesh(barrelGeometry, barrelMaterial);
      barrel.position.y = 0.6;
      obstacleGroup.add(barrel);
    } else if (type === 'cone') {
      const coneGeometry = new THREE.ConeGeometry(0.5, 1.2, 8);
      const coneMaterial = new THREE.MeshStandardMaterial({ 
        color: 0xFF4500,
        emissive: 0x442200
      });
      const cone = new THREE.Mesh(coneGeometry, coneMaterial);
      cone.position.y = 0.6;
      obstacleGroup.add(cone);
    }

    obstacleGroup.position.set(x, 0, z);
    obstacleGroup.userData = { type: 'obstacle' };
    
    return obstacleGroup;
  };

  // Create racing environment with different levels
  const createRacingEnvironment = (scene, level = 1) => {
    // Ground
    const groundGeometry = new THREE.PlaneGeometry(400, 4000);
    const groundMaterial = new THREE.MeshStandardMaterial({ 
      color: 0x2d5a27,
      roughness: 0.8,
      metalness: 0.2
    });
    const ground = new THREE.Mesh(groundGeometry, groundMaterial);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    // Clear previous track
    trackSegmentsRef.current.forEach(segment => scene.remove(segment.mesh));
    roadMarkingsRef.current.forEach(markings => markings.forEach(marking => scene.remove(marking.mesh)));
    crossroadsRef.current.forEach(crossroad => scene.remove(crossroad.mesh));

    trackSegmentsRef.current = [];
    roadMarkingsRef.current = [];
    crossroadsRef.current = [];

    if (level === 1) {
      createStraightTrack(scene);
    } else if (level >= 2) {
      createCurvedTrack(scene);
    }

    // Create checkpoint flags
    checkpointFlagsRef.current.forEach(flag => scene.remove(flag.mesh));
    checkpointFlagsRef.current = [];

    const checkpointPositions = level === 1 ? 
      [{x: 0, z: 100}, {x: 0, z: 500}, {x: 0, z: 900}, {x: 0, z: 1300}, {x: 0, z: 1700}] :
      [{x: 0, z: 100}, {x: 15, z: 400}, {x: -15, z: 700}, {x: 0, z: 1000}, {x: 20, z: 1400}];

    checkpointPositions.forEach((pos, index) => {
      const flag = createCheckpointFlag(pos.x, pos.z, index + 1);
      scene.add(flag);
      checkpointFlagsRef.current.push({
        mesh: flag,
        initialZ: pos.z,
        checkpointNumber: index + 1,
        passed: false
      });
    });

    setTotalCheckpoints(checkpointPositions.length);

    // Add environment objects ONLY on the sides
    for (let i = -15; i <= 15; i++) {
      for (let j = 0; j < 50; j++) {
        if (Math.abs(i) > 12 && Math.random() > 0.8) {
          const treeGeometry = new THREE.ConeGeometry(2, 5, 8);
          const treeMaterial = new THREE.MeshStandardMaterial({ color: 0x228B22 });
          const tree = new THREE.Mesh(treeGeometry, treeMaterial);
          tree.position.set(
            i * 8,
            2.5,
            (j * 50) - 1200
          );
          tree.castShadow = true;
          scene.add(tree);
        }
      }
    }
  };

  // Create straight track (Level 1)
  const createStraightTrack = (scene) => {
    const trackSegmentLength = 200;
    const numberOfSegments = 10;

    for (let i = 0; i < numberOfSegments; i++) {
      const trackGeometry = new THREE.PlaneGeometry(40, trackSegmentLength);
      const trackMaterial = new THREE.MeshStandardMaterial({ 
        color: 0x333333,
        roughness: 0.7,
        metalness: 0.3
      });
      const track = new THREE.Mesh(trackGeometry, trackMaterial);
      track.rotation.x = -Math.PI / 2;
      track.position.y = 0.1;
      track.position.z = i * trackSegmentLength - (numberOfSegments * trackSegmentLength) / 2;
      track.receiveShadow = true;
      scene.add(track);
      trackSegmentsRef.current.push({
        mesh: track,
        initialZ: track.position.z
      });

      const markings = [];
      for (let j = 0; j < 10; j++) {
        for (let lane = -3; lane <= 3; lane += 2) {
          const markingGeometry = new THREE.PlaneGeometry(1, 4);
          const markingMaterial = new THREE.MeshStandardMaterial({ 
            color: 0xffffff,
            emissive: 0x444444
          });
          const marking = new THREE.Mesh(markingGeometry, markingMaterial);
          marking.rotation.x = -Math.PI / 2;
          const markingZ = (j * 20) + (i * trackSegmentLength) - (numberOfSegments * trackSegmentLength) / 2;
          marking.position.set(lane * 3, 0.15, markingZ);
          scene.add(marking);
          markings.push({
            mesh: marking,
            initialZ: markingZ
          });
        }
      }
      roadMarkingsRef.current.push(markings);
    }
  };

  // Create curved track with crossroads (Level 2+)
  const createCurvedTrack = (scene) => {
    const straightSegments = [
      { z: -800, length: 200, curve: false },
      { z: -600, length: 200, curve: false },
      { z: -400, length: 200, curve: false },
      { z: -200, length: 200, curve: false },
      { z: 0, length: 200, curve: false },
      { z: 200, length: 200, curve: false },
      { z: 400, curveRadius: 100, curveAngle: Math.PI/4, curve: true }, // Right curve
      { z: 600, length: 200, curve: false },
      { z: 800, curveRadius: 100, curveAngle: -Math.PI/4, curve: true }, // Left curve
      { z: 1000, length: 200, curve: false },
      { z: 1200, curveRadius: 80, curveAngle: Math.PI/3, curve: true }, // Sharp right
      { z: 1400, length: 200, curve: false },
      { z: 1600, curveRadius: 80, curveAngle: -Math.PI/3, curve: true }, // Sharp left
      { z: 1800, length: 200, curve: false }
    ];

    straightSegments.forEach((segment, i) => {
      if (segment.curve) {
        const curvedSegment = createCurvedRoadSegment(scene, segment.z, segment.curveRadius, segment.curveAngle);
        trackSegmentsRef.current.push({
          mesh: curvedSegment,
          initialZ: segment.z,
          isCurve: true,
          curveRadius: segment.curveRadius,
          curveAngle: segment.curveAngle
        });
      } else {
        const trackGeometry = new THREE.PlaneGeometry(40, segment.length);
        const trackMaterial = new THREE.MeshStandardMaterial({ 
          color: 0x333333,
          roughness: 0.7,
          metalness: 0.3
        });
        const track = new THREE.Mesh(trackGeometry, trackMaterial);
        track.rotation.x = -Math.PI / 2;
        track.position.y = 0.1;
        track.position.z = segment.z;
        track.receiveShadow = true;
        scene.add(track);
        trackSegmentsRef.current.push({
          mesh: track,
          initialZ: segment.z,
          isCurve: false
        });

        // Add crossroads at specific positions
        if (segment.z === 400 || segment.z === 1000) {
          const crossroad = createCrossroad(scene, segment.z + 50);
          crossroadsRef.current.push(crossroad);
        }
      }
    });

    // Add road markings for straight segments
    trackSegmentsRef.current.forEach((segment, i) => {
      if (!segment.isCurve) {
        const markings = [];
        for (let j = 0; j < 5; j++) {
          for (let lane = -3; lane <= 3; lane += 2) {
            const markingGeometry = new THREE.PlaneGeometry(1, 4);
            const markingMaterial = new THREE.MeshStandardMaterial({ 
              color: 0xffffff,
              emissive: 0x444444
            });
            const marking = new THREE.Mesh(markingGeometry, markingMaterial);
            marking.rotation.x = -Math.PI / 2;
            const markingZ = segment.initialZ - 80 + (j * 40);
            marking.position.set(lane * 3, 0.15, markingZ);
            scene.add(marking);
            markings.push({
              mesh: marking,
              initialZ: markingZ
            });
          }
        }
        roadMarkingsRef.current.push(markings);
      }
    });
  };

  // Create Level 3 obstacles
  const createLevel3Obstacles = (scene) => {
    obstaclesRef.current = [];

    const obstaclePositions = [
      // Curved section obstacles
      { x: -8, z: 450, type: 'barrel' },
      { x: 8, z: 470, type: 'cone' },
      { x: -12, z: 490, type: 'barrel' },
      
      // Crossroad area obstacles
      { x: -10, z: 600, type: 'cone' },
      { x: 10, z: 600, type: 'cone' },
      { x: 0, z: 620, type: 'barrel' },
      
      // Sharp curve obstacles
      { x: -5, z: 1250, type: 'barrel' },
      { x: 5, z: 1270, type: 'barrel' },
      { x: -15, z: 1290, type: 'cone' },
      { x: 15, z: 1290, type: 'cone' }
    ];

    obstaclePositions.forEach((pos, index) => {
      const obstacle = createObstacle(pos.x, pos.z, pos.type);
      scene.add(obstacle);
      obstaclesRef.current.push({
        mesh: obstacle,
        initialZ: pos.z
      });
    });
  };

  // Update track segments
  const updateTrackSegments = (playerZ) => {
    const trackSegmentLength = 200;
    const segmentThreshold = trackSegmentLength * 4;

    // Update track segments
    trackSegmentsRef.current.forEach((segment) => {
      const segmentZ = segment.mesh.position.z;
      
      if (playerZ - segmentZ > segmentThreshold) {
        segment.mesh.position.z += trackSegmentLength * trackSegmentsRef.current.length;
      }
    });

    // Update road markings
    roadMarkingsRef.current.forEach((markings) => {
      markings.forEach((marking) => {
        const markingZ = marking.mesh.position.z;
        
        if (playerZ - markingZ > segmentThreshold) {
          marking.mesh.position.z += trackSegmentLength * trackSegmentsRef.current.length;
        }
      });
    });

    // Update checkpoint flags
    checkpointFlagsRef.current.forEach((checkpoint) => {
      const flagZ = checkpoint.mesh.position.z;
      
      if (playerZ - flagZ > segmentThreshold) {
        checkpoint.mesh.position.z += trackSegmentLength * trackSegmentsRef.current.length;
        checkpoint.passed = false;
      }
    });

    // Update obstacles for Level 3
    if (currentLevel === 3) {
      obstaclesRef.current.forEach((obstacle) => {
        const obstacleZ = obstacle.mesh.position.z;
        
        if (playerZ - obstacleZ > segmentThreshold) {
          obstacle.mesh.position.z += trackSegmentLength * trackSegmentsRef.current.length;
        }
      });
    }
  };

  // Check checkpoint passing
  const checkCheckpoints = () => {
    const player = carStates.current.player;
    
    checkpointFlagsRef.current.forEach((checkpoint) => {
      if (!checkpoint.passed && player.position.z > checkpoint.mesh.position.z - 15 && player.position.z < checkpoint.mesh.position.z + 15) {
        checkpoint.passed = true;
        setCheckpointsPassed(prev => {
          const newCount = prev + 1;
          
          // Level up logic
          if (newCount === 3 && currentLevel === 1) {
            setCurrentLevel(2);
            showTemporaryLevelUp('🎉 LEVEL 2 UNLOCKED! CURVED ROADS & CROSSROADS!');
            showLevelBadgeMessage('🏅 LEVEL 2 BADGE EARNED!');
            
            // Recreate environment with curved roads
            if (sceneRef.current) {
              createRacingEnvironment(sceneRef.current, 2);
            }
            
            // Increase opponent speeds
            carStates.current.opponents[0].targetVelocity = 1.8;
            carStates.current.opponents[1].targetVelocity = 1.9;
            carStates.current.opponents[2].targetVelocity = 2.0;
          } else if (newCount === 6 && currentLevel === 2) {
            setCurrentLevel(3);
            showTemporaryLevelUp('🔥 LEVEL 3 UNLOCKED! OBSTACLE COURSE ON CURVED ROADS!');
            showLevelBadgeMessage('⭐ LEVEL 3 BADGE EARNED!');
            
            // Increase opponent speeds and add obstacles
            carStates.current.opponents[0].targetVelocity = 2.1;
            carStates.current.opponents[1].targetVelocity = 2.2;
            carStates.current.opponents[2].targetVelocity = 2.3;
            
            // Create Level 3 obstacles
            if (sceneRef.current) {
              createLevel3Obstacles(sceneRef.current);
            }
          } else {
            if (newCount !== 3 && newCount !== 6) {
              setDebugInfo(`🏁 CHECKPOINT ${checkpoint.checkpointNumber} PASSED!`);
              setTimeout(() => {
                if (!gameFinished && raceStarted && raceReady) {
                  setDebugInfo('Use W A S D or Arrow keys to drive');
                }
              }, 2000);
            }
          }
          
          return newCount;
        });
      }
    });

    // Check opponent checkpoints
    carStates.current.opponents.forEach(opponent => {
      checkpointFlagsRef.current.forEach((checkpoint) => {
        if (opponent.position.z > checkpoint.mesh.position.z - 15 && opponent.position.z < checkpoint.mesh.position.z + 15) {
          opponent.currentCheckpoint = checkpoint.checkpointNumber;
        }
      });
    });
  };

  // Start countdown
  const startCountdown = () => {
    setRaceStarted(true);
    setCountdown(3);
    setDebugInfo('GET READY! RACE STARTS IN 3...');
    
    const countdownInterval = setInterval(() => {
      setCountdown(prev => {
        if (prev <= 1) {
          clearInterval(countdownInterval);
          setRaceReady(true);
          setDebugInfo('GO! GO! GO! 🏁 - Use W/A/S/D to drive!');
          
          // ALL CARS START MOVING
          carStates.current.player.canMove = true;
          carStates.current.opponents.forEach(opponent => {
            opponent.canMove = true;
          });
          
          return 0;
        }
        
        const newCount = prev - 1;
        setDebugInfo(`GET READY! RACE STARTS IN ${newCount}...`);
        return newCount;
      });
    }, 1000);
  };

  // Enhanced collision detection
  const checkCollisions = () => {
    const player = carStates.current.player;

    // Check collisions with opponent cars
    carStates.current.opponents.forEach((opponent, index) => {
      const dx = player.position.x - opponent.position.x;
      const dz = player.position.z - opponent.position.z;
      const distance = Math.sqrt(dx * dx + dz * dz);

      if (distance < 2.0) {
        if (!gameFinished) {
          setGameFinished(true);
          setRaceResult('💥 MAJOR CRASH! GAME OVER');
          setDebugInfo('Major collision with another car!');
          
          carStates.current.player.canMove = false;
          carStates.current.player.velocity = 0;
          
          carStates.current.opponents.forEach(opp => {
            opp.canMove = false;
            opp.velocity = 0;
          });
        }
        return;
      }
    });

    // Check collisions with obstacles in Level 3
    if (currentLevel === 3) {
      obstaclesRef.current.forEach((obstacle) => {
        const dx = player.position.x - obstacle.mesh.position.x;
        const dz = player.position.z - obstacle.mesh.position.z;
        const distance = Math.sqrt(dx * dx + dz * dz);

        if (distance < 1.5) {
          if (!gameFinished) {
            setGameFinished(true);
            setRaceResult('💥 HIT AN OBSTACLE! GAME OVER');
            setDebugInfo('You crashed into an obstacle!');
            
            carStates.current.player.canMove = false;
            carStates.current.player.velocity = 0;
            
            carStates.current.opponents.forEach(opp => {
              opp.canMove = false;
              opp.velocity = 0;
            });
          }
          return;
        }
      });
    }
  };

  // Pause function
  const handlePauseResume = () => {
    if (raceStarted && !gameFinished && raceReady) {
      setGamePaused(prev => {
        const newPausedState = !prev;
        setDebugInfo(newPausedState ? '⏸️ GAME PAUSED' : '▶️ GAME RESUMED');

        if (newPausedState) {
          controlsRef.current = {
            accelerate: false,
            brake: false,
            left: false,
            right: false,
            nitro: false
          };
        }

        return newPausedState;
      });
    }
  };

  // Restart function
  const handleRestart = () => {
    if (frameRef.current) {
      cancelAnimationFrame(frameRef.current);
    }

    // Reset all state
    setRaceStarted(false);
    setGamePaused(false);
    setGameFinished(false);
    setRaceResult('');
    setSpeed(0);
    setLap(1);
    setPosition(1);
    setTime(0);
    setNitro(100);
    setCountdown(0);
    setRaceReady(false);
    setCurrentLevel(1);
    setCheckpointsPassed(0);
    setShowLevelUp(false);
    setLevelUpMessage('');
    setShowLevelBadge(false);
    setLevelBadgeMessage('');
    setDebugInfo('Click START RACE to begin!');
    setHornPlaying(false);

    // Reset controls
    controlsRef.current = {
      accelerate: false,
      brake: false,
      left: false,
      right: false,
      nitro: false
    };

    // Reset player car
    carStates.current.player.position.set(0, 0.5, 0);
    carStates.current.player.rotation = 0;
    carStates.current.player.velocity = 0;
    carStates.current.player.canMove = false;
    carStates.current.player.completedLaps = 0;
    carStates.current.player.currentCheckpoint = 0;

    // Reset opponents
    carStates.current.opponents[0].position.set(-3, 0.5, 0);
    carStates.current.opponents[0].velocity = 0;
    carStates.current.opponents[0].canMove = false;
    carStates.current.opponents[0].targetVelocity = 1.5;
    carStates.current.opponents[0].completedLaps = 0;
    carStates.current.opponents[0].currentCheckpoint = 0;
    carStates.current.opponents[0].curveOffset = 0;

    carStates.current.opponents[1].position.set(3, 0.5, 0);
    carStates.current.opponents[1].velocity = 0;
    carStates.current.opponents[1].canMove = false;
    carStates.current.opponents[1].targetVelocity = 1.6;
    carStates.current.opponents[1].completedLaps = 0;
    carStates.current.opponents[1].currentCheckpoint = 0;
    carStates.current.opponents[1].curveOffset = 0;

    carStates.current.opponents[2].position.set(-6, 0.5, 0);
    carStates.current.opponents[2].velocity = 0;
    carStates.current.opponents[2].canMove = false;
    carStates.current.opponents[2].targetVelocity = 1.7;
    carStates.current.opponents[2].completedLaps = 0;
    carStates.current.opponents[2].currentCheckpoint = 0;
    carStates.current.opponents[2].curveOffset = 0;

    // Recreate environment for Level 1
    if (sceneRef.current) {
      createRacingEnvironment(sceneRef.current, 1);
    }

    // Remove obstacles
    if (sceneRef.current && obstaclesRef.current.length > 0) {
      obstaclesRef.current.forEach(obstacle => {
        sceneRef.current.remove(obstacle.mesh);
      });
      obstaclesRef.current = [];
    }

    // Restart animation
    if (sceneRef.current && cameraRef.current && rendererRef.current) {
      const animate = () => {
        frameRef.current = requestAnimationFrame(animate);
        rendererRef.current.render(sceneRef.current, cameraRef.current);
      };
      animate();
    }
  };

  // Win condition
  const checkWinCondition = () => {
    const allCars = [
      { type: 'player', ...carStates.current.player },
      ...carStates.current.opponents.map((opp, index) => ({ 
        type: 'opponent', 
        index, 
        name: opp.name,
        ...opp 
      }))
    ];

    // Check if any car has completed 3 laps
    allCars.forEach(car => {
      if (car.completedLaps >= 3) {
        if (!gameFinished) {
          if (car.type === 'player') {
            setGameFinished(true);
            setRaceResult('🏆 YOU WIN THE RACE! 🏆');
            setDebugInfo('CONGRATULATIONS! YOU FINISHED FIRST!');
            
            // Show final level badge
            if (currentLevel === 3) {
              showLevelBadgeMessage('🎖️BADGE EARNED!');
            }
          } else {
            setGameFinished(true);
            setRaceResult(`🎯 ${car.name} WINS!`);
            setDebugInfo(`${car.name} finished first! Better luck next time!`);
          }
          
          // STOP ALL CARS
          carStates.current.player.canMove = false;
          carStates.current.opponents.forEach(opponent => {
            opponent.canMove = false;
          });
        }
      }
    });
  };

  // Keyboard controls
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (gameFinished || !raceReady || gamePaused) return;

      const key = event.key.toLowerCase();

      // Prevent default for arrow keys and space
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
        event.preventDefault();
      }

      switch (key) {
        case 'w':
        case 'arrowup':
          controlsRef.current.accelerate = true;
          break;
        case 's':
        case 'arrowdown':
          controlsRef.current.brake = true;
          break;
        case 'a':
        case 'arrowleft':
          controlsRef.current.left = true;
          break;
        case 'd':
        case 'arrowright':
          controlsRef.current.right = true;
          break;
        case 'shift':
        case ' ':
          if (nitro > 0) {
            controlsRef.current.nitro = true;
          }
          break;
        case 'enter':
          if (!raceStarted) {
            startCountdown();
          }
          break;
        case 'h':
          playHornSound();
          break;
        case 'p':
        case 'escape':
          handlePauseResume();
          break;
        case 'r':
          handleRestart();
          break;
      }
    };

    const handleKeyUp = (event) => {
      const key = event.key.toLowerCase();

      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
        event.preventDefault();
      }

      switch (key) {
        case 'w':
        case 'arrowup':
          controlsRef.current.accelerate = false;
          break;
        case 's':
        case 'arrowdown':
          controlsRef.current.brake = false;
          break;
        case 'a':
        case 'arrowleft':
          controlsRef.current.left = false;
          break;
        case 'd':
        case 'arrowright':
          controlsRef.current.right = false;
          break;
        case 'shift':
        case ' ':
          controlsRef.current.nitro = false;
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown, { passive: false });
    window.addEventListener('keyup', handleKeyUp, { passive: false });

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [nitro, raceStarted, gamePaused, gameFinished, raceReady]);

  // Touch/Mouse controls
  const handleControlPress = (control) => {
    if (gamePaused || gameFinished || !raceStarted || !raceReady) return;

    controlsRef.current[control] = true;
  };

  const handleControlRelease = (control) => {
    controlsRef.current[control] = false;
  };

  // Create car function
  const createCar = (color, isPlayer = false) => {
    const carGroup = new THREE.Group();

    // Car body
    const bodyGeometry = new THREE.BoxGeometry(1.8, 0.8, 3.5);
    const bodyMaterial = new THREE.MeshStandardMaterial({
      color: color,
      roughness: 0.3,
      metalness: 0.7
    });
    const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
    body.position.y = 0.4;
    body.castShadow = true;
    carGroup.add(body);

    // Car top
    const topGeometry = new THREE.BoxGeometry(1.4, 0.5, 2);
    const topMaterial = new THREE.MeshStandardMaterial({
      color: isPlayer ? 0x1a3a7d : 0x8b0000
    });
    const top = new THREE.Mesh(topGeometry, topMaterial);
    top.position.set(0, 1.0, 0.3);
    top.castShadow = true;
    carGroup.add(top);

    // Windows
    const windowGeometry = new THREE.BoxGeometry(1.2, 0.3, 1.8);
    const windowMaterial = new THREE.MeshStandardMaterial({
      color: 0x87CEEB,
      transparent: true,
      opacity: 0.2
    });
    const windows = new THREE.Mesh(windowGeometry, windowMaterial);
    windows.position.set(0, 1.0, 0.3);
    carGroup.add(windows);

    // Wheels
    const wheelGeometry = new THREE.CylinderGeometry(0.35, 0.35, 0.25, 12);
    const wheelMaterial = new THREE.MeshStandardMaterial({ color: 0x111111 });

    const wheelPositions = [
      [-0.9, 0.2, 1.2], [0.9, 0.2, 1.2],
      [-0.9, 0.2, -1.2], [0.9, 0.2, -1.2]
    ];

    wheelPositions.forEach((position) => {
      const wheel = new THREE.Mesh(wheelGeometry, wheelMaterial);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(position[0], position[1], position[2]);
      wheel.castShadow = true;
      carGroup.add(wheel);
    });

    return carGroup;
  };

  useEffect(() => {
    if (!mountRef.current) return;

    // Clear scene
    while (mountRef.current.firstChild) {
      mountRef.current.removeChild(mountRef.current.firstChild);
    }

    // Scene setup
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x87CEEB);
    scene.fog = new THREE.Fog(0x87CEEB, 100, 800);
    sceneRef.current = scene;

    // Camera
    const camera = new THREE.PerspectiveCamera(75, window.innerWidth / (window.innerHeight - 100), 0.1, 2000);
    camera.position.set(0, 8, 12);
    cameraRef.current = camera;

    // Renderer
    const renderer = new THREE.WebGLRenderer({ 
      antialias: true,
      powerPreference: "high-performance"
    });
    renderer.setSize(window.innerWidth, window.innerHeight - 100);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    rendererRef.current = renderer;

    mountRef.current.appendChild(renderer.domElement);

    // Lighting
    const ambientLight = new THREE.AmbientLight(0x404040, 0.6);
    scene.add(ambientLight);

    const directionalLight = new THREE.DirectionalLight(0xffffff, 1.0);
    directionalLight.position.set(50, 100, 50);
    directionalLight.castShadow = true;
    directionalLight.shadow.mapSize.width = 2048;
    directionalLight.shadow.mapSize.height = 2048;
    directionalLight.shadow.camera.near = 0.5;
    directionalLight.shadow.camera.far = 500;
    directionalLight.shadow.camera.left = -100;
    directionalLight.shadow.camera.right = 100;
    directionalLight.shadow.camera.top = 100;
    directionalLight.shadow.camera.bottom = -100;
    scene.add(directionalLight);

    // Create racing environment
    createRacingEnvironment(scene, 1);

    // Create player car (Blue)
    const playerCar = createCar(0x2a4b8d, true);
    playerCar.position.copy(carStates.current.player.position);
    scene.add(playerCar);
    playerCarRef.current = playerCar;

    // Create opponent cars (Red, Green, Yellow)
    const opponentColors = [0xff0000, 0x00ff00, 0xffff00];
    opponentCarsRef.current = [];

    carStates.current.opponents.forEach((opponent, index) => {
      const opponentCar = createCar(opponentColors[index]);
      opponentCar.position.copy(opponent.position);
      scene.add(opponentCar);
      opponentCarsRef.current.push(opponentCar);
    });

    // Game loop
    const animate = () => {
      frameRef.current = requestAnimationFrame(animate);

      if (raceStarted && !gamePaused && !gameFinished) {
        updatePlayerCar();
        updateOpponentCars();
        updateCamera();
        updateTrackSegments(carStates.current.player.position.z);
        checkCheckpoints();
        updateRaceProgress();
        checkWinCondition();
        checkCollisions();
      }

      renderer.render(scene, camera);
    };
    animate();

    // Handle resize
    const handleResize = () => {
      camera.aspect = window.innerWidth / (window.innerHeight - 100);
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight - 100);
    };

    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      if (frameRef.current) cancelAnimationFrame(frameRef.current);
      if (mountRef.current && renderer.domElement) {
        mountRef.current.removeChild(renderer.domElement);
      }
      renderer.dispose();
    };
  }, [raceStarted, gamePaused, gameFinished]);

  // Player car update with curved road handling
  const updatePlayerCar = () => {
    const player = carStates.current.player;
    const controls = controlsRef.current;

    if (gamePaused || gameFinished || !player.canMove) return;

    if (raceReady) {
      setTime(prev => prev + 1);
    }

    // ACCELERATION
    if (controls.accelerate && !controls.brake) {
      player.velocity = Math.min(player.velocity + player.acceleration, player.maxSpeed);
    }
    // BRAKING/REVERSING
    else if (controls.brake) {
      if (player.velocity > 0) {
        player.velocity = Math.max(player.velocity - player.brakePower, 0);
      } else {
        player.velocity = Math.max(player.velocity - 0.02, -player.maxSpeed * 0.3);
      }
    }
    // NATURAL DECELERATION
    else {
      if (player.velocity > 0) {
        player.velocity = Math.max(player.velocity - 0.02, 0);
      } else if (player.velocity < 0) {
        player.velocity = Math.min(player.velocity + 0.02, 0);
      }
    }

    // NITRO BOOST
    if (controls.nitro && nitro > 0 && player.velocity > 0) {
      player.velocity = Math.min(player.velocity + player.nitroPower, player.maxSpeed * 1.5);
      setNitro(prev => Math.max(prev - 0.5, 0));
    }

    // STEERING - Enhanced for curved roads
    const turnEffectiveness = Math.min(Math.abs(player.velocity) * 2, 1);

    if (controls.left) {
      player.position.x -= player.turnSpeed * turnEffectiveness * 2;
      player.rotation += player.turnSpeed * turnEffectiveness * 0.5;
    }
    if (controls.right) {
      player.position.x += player.turnSpeed * turnEffectiveness * 2;
      player.rotation -= player.turnSpeed * turnEffectiveness * 0.5;
    }

    // Apply drift/smoothing for curved roads
    player.rotation *= player.driftFactor;

    // UPDATE POSITION with rotation influence
    player.position.z += Math.cos(player.rotation) * player.velocity;
    player.position.x += Math.sin(player.rotation) * player.velocity;

    // BOUNDARY DETECTION
    if (player.position.x < -19 || player.position.x > 19) {
      if (!gameFinished) {
        setGameFinished(true);
        setRaceResult('🚨 CRASH! WENT OFF TRACK 🚨');
        setDebugInfo('You went off the racing track! Game Over!');
        player.velocity = 0;
        player.canMove = false;
        carStates.current.opponents.forEach(opponent => opponent.canMove = false);
      }
      return;
    }

    // Keep player within track boundaries
    player.position.x = Math.max(Math.min(player.position.x, 18), -18);

    // UPDATE CAR IN SCENE
    if (playerCarRef.current) {
      playerCarRef.current.position.copy(player.position);
      playerCarRef.current.rotation.y = player.rotation;

      // Wheel rotation and steering
      const wheels = playerCarRef.current.children.filter(child =>
        child.geometry instanceof THREE.CylinderGeometry
      );
      
      // Front wheels (index 0 and 1) should turn with steering
      if (wheels.length >= 2) {
        wheels[0].rotation.y = controls.left ? 0.3 : controls.right ? -0.3 : 0;
        wheels[1].rotation.y = controls.left ? 0.3 : controls.right ? -0.3 : 0;
      }
      
      wheels.forEach(wheel => {
        wheel.rotation.x += player.velocity * 3;
      });
    }

    setSpeed(Math.round(Math.abs(player.velocity) * 180));

    // Nitro regeneration
    if (!controls.nitro && nitro < 100) {
      setNitro(prev => Math.min(prev + 0.1, 100));
    }
  };

  // Opponent cars with curved road navigation
  const updateOpponentCars = () => {
    carStates.current.opponents.forEach((opponent, index) => {
      if (!opponent.canMove) return;

      // Accelerate to target velocity
      if (opponent.velocity < opponent.targetVelocity) {
        opponent.velocity = Math.min(opponent.velocity + 0.01, opponent.targetVelocity);
      }

      // Enhanced AI for curved roads
      if (currentLevel >= 2) {
        // Simple curve following - adjust position based on z-coordinate
        const curveFactor = Math.sin(opponent.position.z * 0.01) * 3;
        opponent.curveOffset = curveFactor * (opponent.velocity / opponent.targetVelocity);
        
        // Move opponent with curve adjustment
        opponent.position.z += opponent.velocity;
        opponent.position.x = opponent.lane + opponent.curveOffset;
      } else {
        // Straight line movement for level 1
        opponent.position.z += opponent.velocity;
      }

      // Update opponent car in scene
      if (opponentCarsRef.current[index]) {
        opponentCarsRef.current[index].position.copy(opponent.position);
        
        // Add slight rotation for curved roads
        if (currentLevel >= 2) {
          opponentCarsRef.current[index].rotation.y = opponent.curveOffset * 0.1;
        } else {
          opponentCarsRef.current[index].rotation.y = 0;
        }

        const wheels = opponentCarsRef.current[index].children.filter(child =>
          child.geometry instanceof THREE.CylinderGeometry
        );
        wheels.forEach(wheel => {
          wheel.rotation.x += opponent.velocity * 3;
        });
      }
    });
  };

  const updateCamera = () => {
    const player = carStates.current.player;
    if (cameraRef.current && playerCarRef.current) {
      const cameraDistance = 15;
      const cameraHeight = 8;

      // Smooth camera following with rotation
      const targetX = player.position.x - Math.sin(player.rotation) * cameraDistance;
      const targetZ = player.position.z - Math.cos(player.rotation) * cameraDistance;
      
      cameraRef.current.position.x += (targetX - cameraRef.current.position.x) * 0.1;
      cameraRef.current.position.z += (targetZ - cameraRef.current.position.z) * 0.1;
      cameraRef.current.position.y = player.position.y + cameraHeight;

      cameraRef.current.lookAt(
        player.position.x,
        player.position.y + 2,
        player.position.z
      );
    }
  };

  // Race progress
  const updateRaceProgress = () => {
    const player = carStates.current.player;

    if (!raceReady) return;

    // Calculate position
    const allCars = [
      { type: 'player', progress: player.completedLaps * 1000 + player.position.z, ...player },
      ...carStates.current.opponents.map((opp, index) => ({ 
        type: 'opponent', 
        index, 
        progress: opp.completedLaps * 1000 + opp.position.z,
        ...opp 
      }))
    ];

    // Sort by race progress
    allCars.sort((a, b) => b.progress - a.progress);

    // Find player position
    const playerPosition = allCars.findIndex(car => car.type === 'player') + 1;
    setPosition(playerPosition);

    // Lap counting
    if (player.position.z > 2000) {
      player.completedLaps += 1;
      setLap(player.completedLaps + 1);
      player.position.z = 0;
      if (player.completedLaps < 3) {
        setDebugInfo(`🏁 LAP ${player.completedLaps + 1}/3 STARTED!`);
      }
    }

    // Opponent lap counting
    carStates.current.opponents.forEach(opponent => {
      if (opponent.position.z > 2000) {
        opponent.completedLaps += 1;
        opponent.position.z = 0;
      }
    });
  };

  return (
    <div className="app">
      <h1 className="title">🏎️ REAL RACING EXPERIENCE 🏁</h1>

      <div className="game-container">
        <div ref={mountRef} className="game-canvas" />

        {/* Countdown Overlay */}
        {countdown > 0 && (
          <div className="countdown-overlay">
            <div className="countdown-text">
              {countdown === 3 ? 'READY?' : countdown === 2 ? 'SET!' : 'GO!'}
            </div>
          </div>
        )}

        {/* Level Badge Overlay */}
        {showLevelBadge && (
          <div className="level-badge-overlay">
            <div className="level-badge-content">
              <div className="badge-icon">🎖️</div>
              <div className="badge-message">{levelBadgeMessage}</div>
            </div>
          </div>
        )}

        {/* Game HUD */}
        <div className="racing-hud">
          <div className="hud-top">
            <div className="speedometer">
              <div className="speed">{speed}</div>
              <div className="speed-unit">KM/H</div>
            </div>

            <div className="race-info">
              <div className="lap">LAP: {lap}/3</div>
              <div className="position">POS: {position}/4</div>
              <div className="time">TIME: {Math.floor(time / 60)}:{String(time % 60).padStart(2, '0')}</div>
              <div className="level">LEVEL: {currentLevel}</div>
              <div className="checkpoints">CHECKPOINTS: {checkpointsPassed}/{totalCheckpoints}</div>
            </div>

            <div className="nitro-gauge">
              <div className="nitro-label">NITRO</div>
              <div className="nitro-bar">
                <div
                  className="nitro-fill"
                  style={{ width: `${nitro}%` }}
                ></div>
              </div>
            </div>
          </div>

          {/* Debug Info */}
          <div className="debug-info">
            {debugInfo}
            {currentLevel >= 2 && (
              <div className="level-feature"></div>
            )}
            {currentLevel === 3 && (
              <div className="level3-warning"></div>
            )}
          </div>

          {/* Level Up Message */}
          {showLevelUp && (
            <div className="level-up-message">
              {levelUpMessage}
            </div>
          )}

          {controlsRef.current.nitro && nitro > 0 && raceReady && (
            <div className="nitro-effect">⚡ NITRO BOOST ACTIVATED! ⚡</div>
          )}

          {/* Game State Indicators */}
          {gamePaused && (
            <div className="game-state paused">⏸️ GAME PAUSED - Press P to resume</div>
          )}
          {gameFinished && (
            <div className="game-state finished">
              {raceResult}
              <br />
              <button 
                className="restart-button-hud"
                onClick={handleRestart}
              >
                🔄 RESTART GAME
              </button>
            </div>
          )}
        </div>

        {/* Start Screen */}
        {!raceStarted && (
          <div className="start-screen">
            <div className="start-content">
              <h2>🚗 Straight Line Car Racing</h2>
              <div className="instructions">
                <p>🎯 FIRST TO COMPLETE 3 LAPS WINS!</p>
                <p>🔄 LEVEL 2: CURVED ROADS & CROSSROADS!</p>

              </div>
              <div className="controls-info">
                <p><strong>W/↑</strong> = ACCELERATE</p>
                <p><strong>A/←</strong> = TURN LEFT</p>
                <p><strong>D/→</strong> = TURN RIGHT</p>
                <p><strong>S/↓</strong> = BRAKE</p>
                <p><strong>SHIFT/SPACE</strong> = NITRO</p>
                <p><strong>H</strong> = HORN SOUND</p>
                <p><strong>P/ESC</strong> = PAUSE</p>
                <p><strong>R</strong> = RESTART</p>
              </div>
              <button
                className="start-button"
                onClick={startCountdown}
                autoFocus
              >
                START RACE 🏁
              </button>
            </div>
          </div>
        )}

        {/* Game Over Screen */}
        {gameFinished && (
          <div className="game-over-screen">
            <div className="game-over-content">
              <h2>{raceResult}</h2>
              <div className="final-stats">
                <p>Final Position: {position} / 4</p>
                <p>Laps Completed: {Math.min(lap, 3)} / 3</p>
                <p>Final Time: {Math.floor(time / 60)}:{String(time % 60).padStart(2, '0')}</p>
                <p>Top Speed: {speed} km/h</p>
                <p>Level Reached: {currentLevel}</p>
                <p>Checkpoints Passed: {checkpointsPassed}/{totalCheckpoints}</p>
              </div>
              <div className="game-over-buttons">
                <button
                  className="restart-button"
                  onClick={handleRestart}
                >
                  🔄 PLAY AGAIN
                </button>
                <div className="restart-hint">
                  Press <strong>R</strong> to restart quickly
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Mobile Controls */}
        <div className="racing-controls">
          <div className="control-group">
            <div className="steering-controls">
              <button
                className={`control-btn left ${controlsRef.current.left ? 'active' : ''}`}
                onMouseDown={() => handleControlPress('left')}
                onMouseUp={() => handleControlRelease('left')}
                onTouchStart={() => handleControlPress('left')}
                onTouchEnd={() => handleControlRelease('left')}
                disabled={!raceReady}
              >
                LEFT
              </button>

              <button
                className={`control-btn right ${controlsRef.current.right ? 'active' : ''}`}
                onMouseDown={() => handleControlPress('right')}
                onMouseUp={() => handleControlRelease('right')}
                onTouchStart={() => handleControlPress('right')}
                onTouchEnd={() => handleControlRelease('right')}
                disabled={!raceReady}
              >
                RIGHT
              </button>
            </div>

            <div className="drive-controls">
              <button
                className={`control-btn accelerate ${controlsRef.current.accelerate ? 'active' : ''}`}
                onMouseDown={() => handleControlPress('accelerate')}
                onMouseUp={() => handleControlRelease('accelerate')}
                onTouchStart={() => handleControlPress('accelerate')}
                onTouchEnd={() => handleControlRelease('accelerate')}
                disabled={!raceReady}
              >
                GAS
              </button>

              <button
                className={`control-btn brake ${controlsRef.current.brake ? 'active' : ''}`}
                onMouseDown={() => handleControlPress('brake')}
                onMouseUp={() => handleControlRelease('brake')}
                onTouchStart={() => handleControlPress('brake')}
                onTouchEnd={() => handleControlRelease('brake')}
                disabled={!raceReady}
              >
                BRAKE
              </button>
            </div>
          </div>

          <div className="action-controls">
            <button
              className={`control-btn nitro ${controlsRef.current.nitro ? 'active' : ''}`}
              onMouseDown={() => handleControlPress('nitro')}
              onMouseUp={() => handleControlRelease('nitro')}
              onTouchStart={() => handleControlPress('nitro')}
              onTouchEnd={() => handleControlRelease('nitro')}
              disabled={nitro <= 0 || !raceReady}
            >
              ⚡ NITRO
            </button>

            <button
              className={`control-btn horn ${hornPlaying ? 'active' : ''}`}
              onClick={playHornSound}
              disabled={hornPlaying || gamePaused || gameFinished || !raceStarted || !raceReady}
            >
              📢 HORN
            </button>

            <button
              className="control-btn pause"
              onClick={handlePauseResume}
              disabled={!raceStarted || gameFinished || !raceReady}
            >
              ⏸️ PAUSE
            </button>

            <button
              className="control-btn restart"
              onClick={handleRestart}
            >
              🔄 RESTART
            </button>
          </div>
        </div>
      </div>

      <footer className="footer">
        🏎️ BLUE CAR = YOU | 🚗 RED/GREEN/YELLOW = OPPONENTS | 🏁 FIRST TO 3 LAPS WINS!
        <br />
        🚨 <strong>LEVEL 2: CURVED ROADS & CROSSROADS | LEVEL 3: OBSTACLE COURSE!</strong>
      </footer>
    </div>
  );
}