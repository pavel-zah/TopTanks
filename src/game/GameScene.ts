import Phaser from 'phaser';
import { AI, AIM, COLORS, GAME, PROJECTILE, TANK, TERRAIN, TURN } from './constants';
import { TerrainMask } from './core/terrainMask';
import { TURN_STATE, TurnStateMachine } from './core/turnState';
import type { TurnSide, TurnState } from './core/turnState';
import { TerrainRenderer } from './view/TerrainRenderer';
import { analytics } from './services/AnalyticsService';

interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  owner: TurnSide;
  dot: Phaser.GameObjects.Arc;
}

interface TankView {
  root: Phaser.GameObjects.Container;
  turret: Phaser.GameObjects.Container;
  x: number;
}

/**
 * Основная сцена TopTanks: один бой «игрок против ИИ» на разрушаемом рельефе.
 */
export class GameScene extends Phaser.Scene {
  private terrain!: TerrainMask;
  private terrainRenderer!: TerrainRenderer;
  private trajectoryGraphics!: Phaser.GameObjects.Graphics;

  private playerTank!: TankView;
  private enemyTank!: TankView;

  private turn!: TurnStateMachine;
  private projectile: Projectile | null = null;

  private playerHp: number = TANK.maxHp;
  private enemyHp: number = TANK.maxHp;
  private playerAngle: number = AIM.defaultAngle;
  private playerPower: number = AIM.defaultPower;
  private enemyAngle: number = AIM.defaultAngle;
  private enemyPower: number = AIM.defaultPower;
  private enemyAccuracy: number = AI.accuracy;
  private enemyDamageMultiplier = 1;

  private hpGraphics!: Phaser.GameObjects.Graphics;
  private angleText!: Phaser.GameObjects.Text;
  private powerText!: Phaser.GameObjects.Text;
  private statusText!: Phaser.GameObjects.Text;
  private fireButton!: Phaser.GameObjects.Rectangle;
  private fireLabel!: Phaser.GameObjects.Text;

  private resultLayer!: Phaser.GameObjects.Container;
  private resultTitle!: Phaser.GameObjects.Text;
  private resultSubtitle!: Phaser.GameObjects.Text;

  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private keys!: Record<'up' | 'down' | 'left' | 'right', Phaser.Input.Keyboard.Key>;
  private fireKey!: Phaser.Input.Keyboard.Key;
  private restartKey!: Phaser.Input.Keyboard.Key;

  constructor() {
    super('GameScene');
  }

  create(): void {
    this.resetState();

    this.drawBackground();

    this.terrain = new TerrainMask();
    this.terrainRenderer = new TerrainRenderer(this, this.terrain);

    this.playerTank = this.createTankView(TANK.playerX, COLORS.player, COLORS.playerAccent);
    this.enemyTank = this.createTankView(TANK.enemyX, COLORS.enemy, COLORS.enemyAccent);
    this.updateTurretAngles();

    this.trajectoryGraphics = this.add.graphics().setDepth(4);

    this.createHud();
    this.createResultLayer();
    this.bindInput();
    this.updateHud();

    analytics.track('battle_start');
    this.beginTurn();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.onShutdown, this);
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(delta / 1000, 0.05);

    if (this.isPlayerControl()) {
      this.handleAimInput(dt);
      this.updatePlayerTurret();
      this.updateAimText();
      this.drawTrajectory();

      if (Phaser.Input.Keyboard.JustDown(this.fireKey)) {
        this.launchShot('player');
      }
    } else if (this.turn.state === TURN_STATE.PROJECTILE_SIM && this.projectile) {
      this.updateProjectile(dt);
    }

    if (
      this.turn.state === TURN_STATE.BATTLE_END &&
      Phaser.Input.Keyboard.JustDown(this.restartKey)
    ) {
      this.restartBattle();
    }
  }

  private resetState(): void {
    this.turn = new TurnStateMachine('player');
    this.projectile = null;
    this.playerHp = TANK.maxHp;
    this.enemyHp = TANK.maxHp;
    this.playerAngle = AIM.defaultAngle;
    this.playerPower = AIM.defaultPower;
    this.enemyAngle = AIM.defaultAngle;
    this.enemyPower = AIM.defaultPower;
    this.enemyAccuracy = AI.accuracy;
    this.enemyDamageMultiplier = 1;
  }

  private drawBackground(): void {
    const g = this.add.graphics().setDepth(0);
    g.fillStyle(COLORS.sky, 1);
    g.fillRect(0, 0, GAME.width, GAME.height);
    g.fillStyle(COLORS.skyLight, 0.55);
    g.fillRect(0, 0, GAME.width, 150);
    g.fillStyle(COLORS.sun, 0.95);
    g.fillCircle(790, 100, 54);

    g.fillStyle(COLORS.duneFar, 1);
    g.fillPoints(
      [
        [0, 400],
        [130, 325],
        [270, 378],
        [430, 300],
        [600, 372],
        [760, 312],
        [960, 380],
        [960, 640],
        [0, 640],
      ].map(([x, y]) => new Phaser.Math.Vector2(x, y)),
      true,
    );

    g.fillStyle(COLORS.duneMid, 1);
    g.fillPoints(
      [
        [0, 455],
        [170, 405],
        [340, 450],
        [520, 390],
        [700, 445],
        [850, 400],
        [960, 440],
        [960, 640],
        [0, 640],
      ].map(([x, y]) => new Phaser.Math.Vector2(x, y)),
      true,
    );

    g.fillStyle(COLORS.white, 0.35);
    g.fillCircle(180, 110, 34);
    g.fillCircle(220, 122, 24);
    g.fillCircle(590, 78, 26);
    g.fillCircle(624, 88, 18);
  }

  private createTankView(x: number, bodyColor: number, accentColor: number): TankView {
    const root = this.add.container(x, this.terrain.surfaceYAt(x)).setDepth(3);

    const hull = this.add.graphics();
    hull.fillStyle(COLORS.ink, 1);
    hull.fillRoundedRect(-30, -16, 60, 16, 6);
    hull.fillStyle(0x24454d, 1);
    hull.fillRoundedRect(-26, -22, 52, 8, 4);
    hull.fillStyle(bodyColor, 1);
    hull.fillRoundedRect(-25, -34, 50, 20, 6);
    hull.fillStyle(accentColor, 1);
    hull.fillRoundedRect(-17, -31, 16, 6, 3);
    hull.fillStyle(COLORS.ink, 0.3);
    for (const wheelX of [-20, -7, 7, 20]) {
      hull.fillCircle(wheelX, -8, 4);
    }
    root.add(hull);

    const turret = this.add.container(0, -TANK.turretPivotY);
    const gun = this.add.graphics();
    gun.fillStyle(accentColor, 1);
    gun.fillCircle(0, 0, 12);
    gun.fillStyle(COLORS.ink, 1);
    gun.fillRect(0, -5, TANK.barrelLength, 10);
    gun.fillStyle(bodyColor, 1);
    gun.fillRect(4, -3, TANK.barrelLength - 8, 4);
    gun.fillStyle(accentColor, 1);
    gun.fillRoundedRect(TANK.barrelLength - 6, -7, 10, 14, 3);
    turret.add(gun);
    root.add(turret);

    return { root, turret, x };
  }

  private createHud(): void {
    this.hpGraphics = this.add.graphics().setDepth(20);

    const labelStyle: Phaser.Types.GameObjects.Text.TextStyle = {
      fontFamily: 'system-ui, sans-serif',
      fontSize: '18px',
      fontStyle: 'bold',
      color: '#fff4dc',
    };

    const topLabelStyle: Phaser.Types.GameObjects.Text.TextStyle = {
      ...labelStyle,
      color: '#12303a',
    };

    this.add.text(24, 12, 'ВЫ', topLabelStyle).setDepth(21);
    this.add
      .text(GAME.width - 24, 12, 'ПРОТИВНИК', topLabelStyle)
      .setOrigin(1, 0)
      .setDepth(21);

    this.statusText = this.add
      .text(GAME.width / 2, 16, '', {
        ...labelStyle,
        fontSize: '22px',
        color: '#fff4dc',
        stroke: '#12303a',
        strokeThickness: 4,
      })
      .setOrigin(0.5, 0)
      .setDepth(21);

    this.angleText = this.add
      .text(24, GAME.height - 124, '', {
        ...labelStyle,
        fontSize: '20px',
        color: '#12303a',
      })
      .setDepth(21);
    this.powerText = this.add
      .text(24, GAME.height - 94, '', {
        ...labelStyle,
        fontSize: '20px',
        color: '#12303a',
      })
      .setDepth(21);

    this.add
      .text(GAME.width / 2, GAME.height - 17, 'Тяните по полю — прицел · ПРОБЕЛ — выстрел', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '14px',
        color: '#12303a',
      })
      .setOrigin(0.5, 0.5)
      .setDepth(21);

    this.fireButton = this.add
      .rectangle(GAME.width / 2, GAME.height - 54, 190, 52, COLORS.fireButton)
      .setStrokeStyle(3, COLORS.ink)
      .setDepth(22)
      .setInteractive({ useHandCursor: true });

    this.fireLabel = this.add
      .text(GAME.width / 2, GAME.height - 54, 'ОГОНЬ!', {
        ...labelStyle,
        fontSize: '24px',
        color: '#12303a',
      })
      .setOrigin(0.5)
      .setDepth(23);

    this.fireButton.on('pointerdown', () => {
      if (this.isPlayerControl()) this.launchShot('player');
    });
  }

  private createResultLayer(): void {
    this.resultLayer = this.add.container(0, 0).setDepth(40).setVisible(false);

    const shade = this.add
      .rectangle(0, 0, GAME.width, GAME.height, COLORS.ink, 0.72)
      .setOrigin(0, 0);
    const panel = this.add
      .rectangle(GAME.width / 2, GAME.height / 2 - 10, 460, 280, COLORS.cream)
      .setStrokeStyle(4, COLORS.ink);

    this.resultTitle = this.add
      .text(GAME.width / 2, GAME.height / 2 - 92, '', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '48px',
        fontStyle: 'bold',
        color: '#12303a',
      })
      .setOrigin(0.5);

    this.resultSubtitle = this.add
      .text(GAME.width / 2, GAME.height / 2 - 34, '', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '20px',
        color: '#12303a',
      })
      .setOrigin(0.5);

    const restartButton = this.add
      .rectangle(GAME.width / 2, GAME.height / 2 + 52, 220, 56, COLORS.fireButton)
      .setStrokeStyle(3, COLORS.ink)
      .setInteractive({ useHandCursor: true });
    const restartLabel = this.add
      .text(GAME.width / 2, GAME.height / 2 + 52, 'ЗАНОВО (R)', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '21px',
        fontStyle: 'bold',
        color: '#12303a',
      })
      .setOrigin(0.5);

    restartButton.on('pointerdown', () => this.restartBattle());

    this.resultLayer.add([shade, panel, this.resultTitle, this.resultSubtitle, restartButton, restartLabel]);
  }

  private bindInput(): void {
    if (!this.input.keyboard) {
      throw new Error('Keyboard input is unavailable.');
    }

    this.cursors = this.input.keyboard.createCursorKeys();
    this.keys = this.input.keyboard.addKeys({
      up: Phaser.Input.Keyboard.KeyCodes.W,
      down: Phaser.Input.Keyboard.KeyCodes.S,
      left: Phaser.Input.Keyboard.KeyCodes.A,
      right: Phaser.Input.Keyboard.KeyCodes.D,
    }) as Record<'up' | 'down' | 'left' | 'right', Phaser.Input.Keyboard.Key>;
    this.fireKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    this.restartKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.R);

    this.input.on('pointerdown', this.handlePointerAim, this);
    this.input.on('pointermove', this.handlePointerAim, this);
  }

  private onShutdown(): void {
    this.input.off('pointerdown', this.handlePointerAim, this);
    this.input.off('pointermove', this.handlePointerAim, this);
    this.terrainRenderer.destroy();
  }

  /** Игрок управляет прицелом и огнём только в свой ход. */
  private isPlayerControl(): boolean {
    return (
      this.turn.state === TURN_STATE.PLAYER_CONTROL &&
      this.turn.activeSide === 'player'
    );
  }

  private handlePointerAim(pointer: Phaser.Input.Pointer): void {
    if (!this.isPlayerControl() || !pointer.isDown) return;
    if (pointer.y > GAME.height - 140) return;

    const pivotX = TANK.playerX;
    const pivotY = this.terrain.surfaceYAt(pivotX) - TANK.turretPivotY;
    const dx = pointer.x - pivotX;
    const dy = pivotY - pointer.y;
    if (dx <= 20) return;

    const distance = Math.hypot(dx, dy);
    this.playerAngle = Phaser.Math.Clamp(
      Phaser.Math.RadToDeg(Math.atan2(dy, dx)),
      AIM.minAngle,
      AIM.maxAngle,
    );
    this.playerPower = Phaser.Math.Clamp(
      Math.round(distance / 4.2),
      AIM.minPower,
      AIM.maxPower,
    );
  }

  private handleAimInput(dt: number): void {
    if (!this.isPlayerControl()) return;

    const left = this.cursors.left.isDown || this.keys.left.isDown;
    const right = this.cursors.right.isDown || this.keys.right.isDown;
    const up = this.cursors.up.isDown || this.keys.up.isDown;
    const down = this.cursors.down.isDown || this.keys.down.isDown;

    if (left) this.playerAngle -= AIM.angleSpeed * dt;
    if (right) this.playerAngle += AIM.angleSpeed * dt;
    if (up) this.playerPower += AIM.powerSpeed * dt;
    if (down) this.playerPower -= AIM.powerSpeed * dt;

    this.playerAngle = Phaser.Math.Clamp(this.playerAngle, AIM.minAngle, AIM.maxAngle);
    this.playerPower = Phaser.Math.Clamp(this.playerPower, AIM.minPower, AIM.maxPower);
  }

  private updateTurretAngles(): void {
    this.updatePlayerTurret();
    this.enemyTank.turret.rotation =
      Math.PI + Phaser.Math.DegToRad(this.enemyAngle);
  }

  private updatePlayerTurret(): void {
    this.playerTank.turret.rotation = -Phaser.Math.DegToRad(this.playerAngle);
  }

  private updateAimText(): void {
    this.angleText.setText(`УГОЛ ${Math.round(this.playerAngle)}°`);
    this.powerText.setText(`СИЛА ${Math.round(this.playerPower)}`);
  }

  private drawTrajectory(): void {
    const g = this.trajectoryGraphics;
    g.clear();

    const start = this.getMuzzle('player', this.playerAngle);
    const velocity = this.getVelocity('player', this.playerAngle, this.playerPower);
    let x = start.x;
    let y = start.y;
    let vx = velocity.vx;
    let vy = velocity.vy;
    const step = 0.065;

    g.fillStyle(COLORS.trajectory, 0.75);
    for (let i = 0; i < 30; i += 1) {
      vy += PROJECTILE.gravity * step;
      x += vx * step;
      y += vy * step;

      if (x < 0 || x > GAME.width || y > GAME.height) break;
      if (this.terrain.isSolid(x, y)) {
        g.fillCircle(x, y, 4);
        break;
      }
      if (i % 2 === 1) {
        g.fillCircle(x, y, 3);
      }
    }
  }

  private getMuzzle(owner: TurnSide, angleDeg: number): { x: number; y: number } {
    const tankX = owner === 'player' ? TANK.playerX : TANK.enemyX;
    const pivotY = this.terrain.surfaceYAt(tankX) - TANK.turretPivotY;
    const rotation = this.getBarrelRotation(owner, angleDeg);
    const length = TANK.barrelLength + 4;
    return {
      x: tankX + Math.cos(rotation) * length,
      y: pivotY + Math.sin(rotation) * length,
    };
  }

  private getVelocity(
    owner: TurnSide,
    angleDeg: number,
    power: number,
  ): { vx: number; vy: number } {
    const speed =
      PROJECTILE.minSpeed +
      (power / AIM.maxPower) * (PROJECTILE.maxSpeed - PROJECTILE.minSpeed);
    const rotation = this.getBarrelRotation(owner, angleDeg);
    return {
      vx: Math.cos(rotation) * speed,
      vy: Math.sin(rotation) * speed,
    };
  }

  private getBarrelRotation(owner: TurnSide, angleDeg: number): number {
    const radians = Phaser.Math.DegToRad(angleDeg);
    return owner === 'player' ? -radians : Math.PI + radians;
  }

  private launchShot(owner: TurnSide): void {
    if (
      this.turn.state !== TURN_STATE.PLAYER_CONTROL ||
      owner !== this.turn.activeSide
    ) {
      return;
    }
    this.turn.beginProjectile();

    const angle = owner === 'player' ? this.playerAngle : this.enemyAngle;
    const power = owner === 'player' ? this.playerPower : this.enemyPower;
    const muzzle = this.getMuzzle(owner, angle);
    const velocity = this.getVelocity(owner, angle, power);

    this.trajectoryGraphics.clear();
    this.setFireEnabled(false);
    this.updateStatus(owner === 'player' ? 'Снаряд в полёте…' : 'Ход противника…');

    const dot = this.add
      .circle(muzzle.x, muzzle.y, PROJECTILE.radius, COLORS.projectile)
      .setStrokeStyle(2, COLORS.ink)
      .setDepth(6);

    this.projectile = {
      x: muzzle.x,
      y: muzzle.y,
      vx: velocity.vx,
      vy: velocity.vy,
      owner,
      dot,
    };

    analytics.track(owner === 'player' ? 'shot_player' : 'shot_enemy', {
      angle: Math.round(angle),
      power: Math.round(power),
    });
  }

  private updateProjectile(dt: number): void {
    const projectile = this.projectile;
    if (!projectile) return;

    const steps = 4;
    const h = Math.min(dt, 0.04) / steps;

    for (let i = 0; i < steps; i += 1) {
      projectile.vy += PROJECTILE.gravity * h;
      projectile.x += projectile.vx * h;
      projectile.y += projectile.vy * h;

      const targetX = projectile.owner === 'player' ? TANK.enemyX : TANK.playerX;
      const targetY = this.terrain.surfaceYAt(targetX) - TANK.hitOffsetY;
      const hitDistance = Phaser.Math.Distance.Between(
        projectile.x,
        projectile.y,
        targetX,
        targetY,
      );

      if (hitDistance <= TANK.hitRadius) {
        this.resolveExplosion(projectile.x, projectile.y, true);
        return;
      }

      if (
        projectile.x < -40 ||
        projectile.x > GAME.width + 40 ||
        projectile.y > GAME.height + 200
      ) {
        this.resolveMiss();
        return;
      }

      if (this.terrain.isSolid(projectile.x, projectile.y)) {
        this.resolveExplosion(projectile.x, projectile.y, false);
        return;
      }
    }

    projectile.dot.setPosition(projectile.x, projectile.y);
  }

  private resolveMiss(): void {
    const projectile = this.projectile;
    if (projectile) {
      projectile.dot.destroy();
      this.projectile = null;
    }

    this.turn.beginRetreat();
    this.updateStatus('Промах!');
    const turn = this.turn;
    this.time.delayedCall(TURN.missRetreatMs, () => {
      if (this.turn !== turn || turn.state !== TURN_STATE.RETREAT) return;
      this.finishTurn();
    });
  }

  private resolveExplosion(x: number, y: number, directHit: boolean): void {
    const projectile = this.projectile;
    if (!projectile) return;

    const owner = projectile.owner;
    projectile.dot.destroy();
    this.projectile = null;
    this.turn.beginRetreat();
    this.updateStatus('ВЗРЫВ!');

    const centers = {
      player: {
        x: TANK.playerX,
        y: this.terrain.surfaceYAt(TANK.playerX) - TANK.hitOffsetY,
      },
      enemy: {
        x: TANK.enemyX,
        y: this.terrain.surfaceYAt(TANK.enemyX) - TANK.hitOffsetY,
      },
    };

    this.spawnExplosion(x, y);
    this.applyDamage(x, y, owner, directHit, centers);

    const dirty = this.terrain.destroyAt(x, y, TERRAIN.craterRadius);
    this.terrainRenderer.redraw(dirty);
    this.syncTankGround();
    this.updateHud();

    const battleOver = this.playerHp <= 0 || this.enemyHp <= 0;
    const delay = battleOver ? TURN.battleEndDelayMs : TURN.explosionRetreatMs;
    const turn = this.turn;
    this.time.delayedCall(delay, () => {
      if (this.turn !== turn || turn.state !== TURN_STATE.RETREAT) return;
      this.finishTurn();
    });
  }

  private applyDamage(
    x: number,
    y: number,
    owner: TurnSide,
    directHit: boolean,
    centers: Record<TurnSide, { x: number; y: number }>,
  ): void {
    const targets: TurnSide[] = ['player', 'enemy'];
    const directTarget: TurnSide = owner === 'player' ? 'enemy' : 'player';

    for (const target of targets) {
      const hp = target === 'player' ? this.playerHp : this.enemyHp;
      if (hp <= 0) continue;

      const center = centers[target];
      const distance = Phaser.Math.Distance.Between(x, y, center.x, center.y);
      let damage = 0;

      if (directHit && target === directTarget) {
        damage = PROJECTILE.maxDirectDamage;
      } else if (distance <= PROJECTILE.explosionRadius) {
        const ratio = distance / PROJECTILE.explosionRadius;
        damage = Math.round(
          Phaser.Math.Linear(
            PROJECTILE.maxSplashDamage,
            PROJECTILE.minSplashDamage,
            ratio,
          ),
        );
      }

      if (owner === 'enemy' && damage > 0) {
        damage = Math.round(damage * this.enemyDamageMultiplier);
      }
      if (damage <= 0) continue;

      if (target === 'player') {
        this.playerHp = Math.max(0, this.playerHp - damage);
      } else {
        this.enemyHp = Math.max(0, this.enemyHp - damage);
      }

      this.spawnDamageText(center.x, center.y - 34, damage);
      analytics.track('hit_tank', { target, damage, owner });
    }
  }

  private spawnExplosion(x: number, y: number): void {
    this.cameras.main.shake(110, 0.004);

    const flash = this.add
      .circle(x, y, 14, COLORS.explosion, 0.95)
      .setDepth(8)
      .setStrokeStyle(3, COLORS.ink);
    this.tweens.add({
      targets: flash,
      scale: 4.2,
      alpha: 0,
      duration: 280,
      onComplete: () => flash.destroy(),
    });

    for (let i = 0; i < 10; i += 1) {
      const angle = Phaser.Math.FloatBetween(0, Math.PI * 2);
      const speed = Phaser.Math.Between(45, 120);
      const particle = this.add
        .circle(x, y, Phaser.Math.Between(3, 6), i % 2 === 0 ? COLORS.terrainDark : COLORS.explosion)
        .setDepth(7);
      this.tweens.add({
        targets: particle,
        x: x + Math.cos(angle) * speed,
        y: y + Math.sin(angle) * speed + 30,
        alpha: 0,
        duration: Phaser.Math.Between(420, 650),
        ease: 'Quad.easeOut',
        onComplete: () => particle.destroy(),
      });
    }
  }

  private spawnDamageText(x: number, y: number, damage: number): void {
    const text = this.add
      .text(x, y, `-${damage}`, {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '30px',
        fontStyle: 'bold',
        color: '#fff4dc',
        stroke: '#12303a',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(25);

    this.tweens.add({
      targets: text,
      y: y - 46,
      alpha: 0,
      duration: 750,
      ease: 'Quad.easeOut',
      onComplete: () => text.destroy(),
    });
  }

  private findEnemyShot(): { angle: number; power: number } {
    const playerCenterY = this.terrain.surfaceYAt(TANK.playerX) - TANK.hitOffsetY;
    let best = { angle: 50, power: 65, score: Number.POSITIVE_INFINITY };

    for (let angle = AI.minAngle; angle <= AI.maxAngle; angle += AI.angleStep) {
      for (let power = AI.minPower; power <= AI.maxPower; power += AI.powerStep) {
        const impact = this.simulateEnemyShot(angle, power);
        const distance = Phaser.Math.Distance.Between(
          impact.x,
          impact.y,
          TANK.playerX,
          playerCenterY,
        );
        if (distance < best.score) {
          best = { angle, power, score: distance };
        }
      }
    }

    const errorScale = 1 - this.enemyAccuracy;
    const angleNoise = Phaser.Math.FloatBetween(-1, 1) * errorScale * 24;
    const powerNoise = Phaser.Math.FloatBetween(-1, 1) * errorScale * 20;

    return {
      angle: Phaser.Math.Clamp(best.angle + angleNoise, AIM.minAngle, AIM.maxAngle),
      power: Phaser.Math.Clamp(best.power + powerNoise, AIM.minPower, AIM.maxPower),
    };
  }

  private simulateEnemyShot(angle: number, power: number): { x: number; y: number } {
    const muzzle = this.getMuzzle('enemy', angle);
    const velocity = this.getVelocity('enemy', angle, power);
    let x = muzzle.x;
    let y = muzzle.y;
    let vx = velocity.vx;
    let vy = velocity.vy;
    const step = 0.07;

    for (let i = 0; i < 90; i += 1) {
      vy += PROJECTILE.gravity * step;
      x += vx * step;
      y += vy * step;

      const playerCenterY =
        this.terrain.surfaceYAt(TANK.playerX) - TANK.hitOffsetY;
      const hitDistance = Phaser.Math.Distance.Between(
        x,
        y,
        TANK.playerX,
        playerCenterY,
      );
      if (hitDistance <= TANK.hitRadius) return { x, y };
      if (x < 0 || x > GAME.width + 40 || y > GAME.height + 200) return { x, y };
      if (this.terrain.isSolid(x, y)) return { x, y };
    }

    return { x, y };
  }

  /** Проверяет, что отложенный таймер всё ещё относится к текущему бою/ходу. */
  private isSameTurn(
    turn: TurnStateMachine,
    state: TurnState,
    side: TurnSide,
    turnNumber: number,
  ): boolean {
    return (
      this.turn === turn &&
      turn.state === state &&
      turn.activeSide === side &&
      turn.turnNumber === turnNumber
    );
  }

  /** Начало хода активной стороны: TURN_START → PLAYER_CONTROL. */
  private beginTurn(): void {
    analytics.track('turn_start', {
      side: this.turn.activeSide,
      turn: this.turn.turnNumber,
    });
    this.turn.completeTurnStart();
    this.trajectoryGraphics.clear();

    if (this.turn.activeSide === 'player') {
      this.updateStatus('ВАШ ХОД');
      this.setFireEnabled(true);
      this.updateAimText();
      return;
    }

    this.updateStatus('ХОД ПРОТИВНИКА');
    this.setFireEnabled(false);

    const turn = this.turn;
    const side = turn.activeSide;
    const turnNumber = turn.turnNumber;
    this.time.delayedCall(AI.turnDelayMs, () => {
      if (!this.isSameTurn(turn, TURN_STATE.PLAYER_CONTROL, side, turnNumber)) {
        return;
      }
      const shot = this.findEnemyShot();
      this.enemyAngle = shot.angle;
      this.enemyPower = shot.power;
      this.updateTurretAngles();

      this.time.delayedCall(AI.shotDelayMs, () => {
        if (!this.isSameTurn(turn, TURN_STATE.PLAYER_CONTROL, side, turnNumber)) {
          return;
        }
        this.launchShot('enemy');
      });
    });
  }

  /** Завершение паузы RETREAT: TURN_END → BATTLE_END или следующий TURN_START. */
  private finishTurn(): void {
    this.turn.finishRetreat();
    const battleOver = this.playerHp <= 0 || this.enemyHp <= 0;
    const playerWon = this.enemyHp <= 0;
    this.turn.finishTurn(battleOver);

    if (this.turn.state === TURN_STATE.BATTLE_END) {
      this.endBattle(playerWon);
      return;
    }

    this.beginTurn();
  }

  private endBattle(playerWon: boolean): void {
    if (this.turn.state !== TURN_STATE.BATTLE_END || this.resultLayer.visible) {
      return;
    }

    this.trajectoryGraphics.clear();
    this.setFireEnabled(false);
    this.updateStatus('Бой окончен');

    this.resultTitle.setText(playerWon ? 'ПОБЕДА!' : 'ПОРАЖЕНИЕ');
    this.resultTitle.setColor(playerWon ? '#1f9d8b' : '#d95d39');
    this.resultSubtitle.setText(
      playerWon ? 'Вражеский танк уничтожен.' : 'Ваш танк уничтожен.',
    );
    this.resultLayer.setVisible(true);

    analytics.track('battle_end', { result: playerWon ? 'win' : 'lose' });
  }

  private restartBattle(): void {
    analytics.track('battle_restart');
    this.scene.restart();
  }

  private syncTankGround(): void {
    this.playerTank.root.y = this.terrain.surfaceYAt(TANK.playerX);
    this.enemyTank.root.y = this.terrain.surfaceYAt(TANK.enemyX);
  }

  private setFireEnabled(enabled: boolean): void {
    this.fireButton.setFillStyle(
      enabled ? COLORS.fireButton : COLORS.fireButtonDisabled,
    );
    this.fireButton.input!.enabled = enabled;
    this.fireLabel.setAlpha(enabled ? 1 : 0.55);
  }

  private updateHud(): void {
    const barWidth = 240;
    const barHeight = 18;
    const leftX = 70;
    const rightX = GAME.width - 70 - barWidth;
    const y = 40;

    this.hpGraphics.clear();

    this.hpGraphics.fillStyle(COLORS.hpBack, 0.9);
    this.hpGraphics.fillRoundedRect(leftX, y, barWidth, barHeight, 9);
    this.hpGraphics.fillRoundedRect(rightX, y, barWidth, barHeight, 9);

    const playerRatio = this.playerHp / TANK.maxHp;
    const enemyRatio = this.enemyHp / TANK.maxHp;

    if (playerRatio > 0) {
      this.hpGraphics.fillStyle(COLORS.hpPlayer, 1);
      this.hpGraphics.fillRoundedRect(
        leftX + 2,
        y + 2,
        Math.max(4, (barWidth - 4) * playerRatio),
        barHeight - 4,
        6,
      );
    }

    if (enemyRatio > 0) {
      this.hpGraphics.fillStyle(COLORS.hpEnemy, 1);
      this.hpGraphics.fillRoundedRect(
        rightX + 2,
        y + 2,
        Math.max(4, (barWidth - 4) * enemyRatio),
        barHeight - 4,
        6,
      );
    }
  }

  private updateStatus(text: string): void {
    this.statusText.setText(text);
  }
}
