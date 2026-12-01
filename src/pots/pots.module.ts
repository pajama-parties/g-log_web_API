import { Module } from '@nestjs/common';
import { PhotoStorage } from '../community/photo-storage.js';
import { PotsController } from './pots.controller.js';
import { PotsService } from './pots.service.js';

@Module({
  controllers: [PotsController],
  providers: [PotsService, PhotoStorage],
  exports: [PotsService],
})
export class PotsModule {}
