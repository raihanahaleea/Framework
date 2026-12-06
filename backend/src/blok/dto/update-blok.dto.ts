// src/blok/dto/update-blok.dto.ts
import { PartialType } from '@nestjs/mapped-types';
import { CreateBlokDto } from './create-blok.dto';

export class UpdateBlokDto extends PartialType(CreateBlokDto) {}
