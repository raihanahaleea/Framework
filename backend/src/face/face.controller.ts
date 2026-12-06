import { Controller, Get, Post, Body, Param, Req, UseGuards } from '@nestjs/common';
import { FaceService } from './face.service';
import { EnrollFaceDto } from './dto/enroll-face.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '@prisma/client';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('face')
export class FaceController {
  constructor(private readonly faceService: FaceService) {}

  @Get('status')
  @Roles(Role.PENGHUNI, Role.PENGURUS, Role.ADMIN)
  getMyStatus(@Req() req: any) {
    const userId = req.user?.id || req.user?.sub;
    return this.faceService.getMyStatus(userId);
  }

  @Post('enroll')
  @Roles(Role.PENGHUNI, Role.PENGURUS, Role.ADMIN)
  enroll(@Req() req: any, @Body() dto: EnrollFaceDto) {
    const userId = req.user?.id || req.user?.sub;
    return this.faceService.enrollFace(userId, dto, req.ip);
  }

  @Post('reset/:userId')
  @Roles(Role.ADMIN)
  resetUserFace(@Req() req: any, @Param('userId') targetUserId: string) {
    const adminId = req.user?.id || req.user?.sub;
    return this.faceService.resetUserFace(adminId, targetUserId, req.ip);
  }
}
