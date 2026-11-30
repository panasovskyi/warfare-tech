import { HttpStatus } from '@nestjs/common';
import type { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcrypt';
import type { User } from 'generated/prisma/client';
import { AuthService } from 'src/auth/auth.service';
import type { TokenPayload } from 'src/auth/auth.types';
import { ApiError } from 'src/exceptions/api-error.exception';
import type { UserService } from 'src/user/user.service';

jest.mock('@nestjs/jwt', () => ({ JwtService: class {} }));

const PASSWORD = 'correct-password';

const user = {
  id: 'user-id',
  role: 'ADMIN',
  password: bcrypt.hashSync(PASSWORD, 4),
} as User;

const setup = () => {
  const findByEmailOrLogin = jest.fn<Promise<User | null>, [string]>();
  const sign = jest.fn<string, [TokenPayload]>();

  const service = new AuthService(
    { findByEmailOrLogin } as unknown as UserService,
    { sign } as unknown as JwtService,
  );

  findByEmailOrLogin.mockResolvedValue(user);
  sign.mockReturnValue('signed-token');

  return { service, findByEmailOrLogin, sign };
};

const expectUnauthorized = async (promise: Promise<unknown>) => {
  const error = await promise.catch((reason: unknown) => reason);

  expect(error).toBeInstanceOf(ApiError);

  const apiError = error as ApiError;

  expect(apiError.getStatus()).toBe(HttpStatus.UNAUTHORIZED);
  expect(apiError.message).toBe('Login and/or password is wrong');
};

describe('AuthService', () => {
  describe('login', () => {
    it('returns an access token and the user when the password is correct', async () => {
      const { service, findByEmailOrLogin } = setup();

      const result = await service.login({
        identifier: 'admin',
        password: PASSWORD,
      });

      expect(findByEmailOrLogin).toHaveBeenCalledWith('admin');
      expect(result).toEqual({ accessToken: 'signed-token', user });
    });

    it('puts only the user id and role into the token', async () => {
      const { service, sign } = setup();

      await service.login({ identifier: 'admin', password: PASSWORD });

      expect(sign).toHaveBeenCalledWith({ id: user.id, role: user.role });
    });

    it('rejects a wrong password', async () => {
      const { service, sign } = setup();

      await expectUnauthorized(
        service.login({ identifier: 'admin', password: 'wrong-password' }),
      );
      expect(sign).not.toHaveBeenCalled();
    });

    it('rejects an unknown user with the same error as a wrong password', async () => {
      const { service, findByEmailOrLogin, sign } = setup();
      findByEmailOrLogin.mockResolvedValue(null);

      await expectUnauthorized(
        service.login({ identifier: 'nobody', password: PASSWORD }),
      );
      expect(sign).not.toHaveBeenCalled();
    });

    it('rejects an unknown user even when the password matches the mock hash', async () => {
      const { service, findByEmailOrLogin, sign } = setup();
      findByEmailOrLogin.mockResolvedValue(null);

      await expectUnauthorized(
        service.login({ identifier: 'nobody', password: 'mock-password' }),
      );
      expect(sign).not.toHaveBeenCalled();
    });
  });
});
