import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { Device } from '../database/schema/entities/service/device.entity.js';
import { Notification } from '../database/schema/entities/service/notification.entity.js';
import { Plant } from '../database/schema/entities/service/plant.entity.js';
import { UserProfile } from '../database/schema/entities/service/user-profile.entity.js';
import { OFFLINE_AFTER_MS, lastSeenOf, offlineAlert } from './offline-alert.js';

/**
 * 오프라인 판정 주기 작업 (기획서 3장: 2시간 넘게 값이 오지 않으면 오프라인 알림).
 * 화분의 '오프라인' 상태 자체는 저장하지 않고 조회할 때 계산하므로(enums.ts), 여기서는 알림만 만듦.
 */
@Injectable()
export class OfflineCheckService {
  private readonly logger = new Logger(OfflineCheckService.name);

  constructor(@InjectDataSource() private readonly db: DataSource) {}

  @Cron(CronExpression.EVERY_10_MINUTES, { name: 'offline-check', waitForCompletion: true })
  async run(): Promise<void> {
    try {
      const created = await this.check(new Date());
      if (created > 0) this.logger.log(`오프라인 알림 ${created}건 생성`);
    } catch (err) {
      // 다음 주기에 다시 시도. 예외를 밖으로 던지지 않음
      this.logger.error('오프라인 판정 실패', err instanceof Error ? err.stack : String(err));
    }
  }

  /** 지금 오프라인인 화분마다 알림을 확인하고 새로 만든 개수를 돌려줌 */
  async check(now: Date): Promise<number> {
    const cutoff = new Date(now.getTime() - OFFLINE_AFTER_MS);
    // 후보: 화분에 연결된 센서 중 마지막 수신이 2시간 넘은 것 (한 번도 측정값이 없는 화분은 제외)
    const candidates = await this.db
      .getRepository(Device)
      .createQueryBuilder('d')
      .innerJoin(Plant, 'p', 'p.id = d.plantId AND p.deletedAt IS NULL')
      .select('d.plantId', 'plantId')
      .where('p.lastMeasuredAt IS NOT NULL')
      .andWhere('COALESCE(d.lastSeenAt, p.lastMeasuredAt) < :cutoff', { cutoff })
      .getRawMany<{ plantId: string | number }>();

    let created = 0;
    for (const { plantId } of candidates) {
      if (await this.checkPlant(Number(plantId), now)) created += 1;
    }
    return created;
  }

  /**
   * 화분 하나 확인. 측정값 수신(SensorsService.ingest)과 같은 화분 행 잠금을 잡고 다시 읽어서,
   * 확인하는 사이에 값이 들어왔으면 알림을 만들지 않음.
   */
  private async checkPlant(plantId: number, now: Date): Promise<boolean> {
    return this.db.transaction(async (em) => {
      const plant = await em.findOne(Plant, { where: { id: plantId }, lock: { mode: 'pessimistic_write' } });
      const device = plant ? await em.findOne(Device, { where: { plantId } }) : null;
      if (!plant || !device) return false;

      const [lastAlert, profile] = await Promise.all([
        em.findOne(Notification, {
          select: { id: true, createdAt: true },
          where: { plantId, tone: 'OFFLINE' },
          order: { createdAt: 'DESC', id: 'DESC' },
          withDeleted: true, // 알림함에서 지웠어도 같은 끊김으로 다시 만들지 않음
        }),
        em.findOne(UserProfile, { where: { userId: plant.userId } }),
      ]);

      const alert = offlineAlert(
        lastSeenOf(device, plant),
        lastAlert?.createdAt ?? null,
        now,
        profile?.notifyOffline ?? true, // 프로필이 없으면 기본값(받기)
      );
      if (!alert) return false;
      await em.insert(Notification, { userId: plant.userId, plantId, ...alert });
      // TODO(2차 작업): 카카오톡 메시지 전송에 동의한 사용자에게 같은 내용 발송
      return true;
    });
  }
}
