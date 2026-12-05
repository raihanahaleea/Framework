// src/lantai/dto/update-lantai.dto.ts
import { PartialType } from '@nestjs/mapped-types';
import { CreateLantaiDto } from './create-lantai.dto';

export class UpdateLantaiDto extends PartialType(CreateLantaiDto) {}
