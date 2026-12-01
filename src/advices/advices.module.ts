import { Module } from '@nestjs/common';
import { AdviceWriter } from './advice-writer.js';
import { AdvicesController } from './advices.controller.js';
import { AdvicesService } from './advices.service.js';

@Module({
  controllers: [AdvicesController],
  providers: [AdvicesService, AdviceWriter],
})
export class AdvicesModule {}
