import {
  Body,
  Controller,
  Post,
  UnauthorizedException,
  BadRequestException,
} from '@nestjs/common';
import { AuthService } from './auth.service';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('register')
  register(
    @Body() body: { email: string; password: string; displayName: string },
  ) {
    try {
      return this.auth.register(body.email, body.password, body.displayName);
    } catch (e) {
      throw new BadRequestException(
        e instanceof Error ? e.message : 'Register failed',
      );
    }
  }

  @Post('login')
  login(@Body() body: { email: string; password: string }) {
    const result = this.auth.login(body.email, body.password);
    if (!result) throw new UnauthorizedException('Invalid credentials');
    return result;
  }

  @Post('guest')
  guest(@Body() body: { displayName?: string }) {
    return this.auth.guest(body?.displayName);
  }
}
