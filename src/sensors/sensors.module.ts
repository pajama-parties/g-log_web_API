import { Module } from '@nestjs/common';
import { OfflineCheckService } from './offline-check.service.js';
import { SensorsController } from './sensors.controller.js';
import { SensorsService } from './sensors.service.js';

@Module({
  controllers: [SensorsController],
  providers: [SensorsService, OfflineCheckService],
})
export class SensorsModule {}
