import bcrypt from 'bcrypt';
import type { User } from 'generated/prisma/client';
import { ApiError } from 'src/exceptions/api-error.exception';
import type { PrismaService } from 'src/prisma/prisma.service';
import { UserService } from 'src/user/user.service';

type CreateArgs = { data: Parameters<UserService['create']>[0] };

const payload = {
  fullName: 'John Doe',
  login: 'johndoe',
  email: 'john@example.com',
  password: 'password123',
};

const existingUser = {} as User;

const setup = () => {
  const createUser = jest.fn<Promise<User>, [CreateArgs]>();
  const prisma = { user: { create: createUser } };
  const service = new UserService(prisma as unknown as PrismaService);

  const findByEmail = jest.spyOn(service, 'findByEmail');
  const findByLogin = jest.spyOn(service, 'findByLogin');

  findByEmail.mockResolvedValue(null);
  findByLogin.mockResolvedValue(null);

  return { service, createUser, findByEmail, findByLogin };
};

describe('UserService', () => {
  describe('create', () => {
    it('throws an email error when the email is already taken', async () => {
      const { service, createUser, findByEmail } = setup();
      findByEmail.mockResolvedValue(existingUser);

      const promise = service.create(payload);

      await expect(promise).rejects.toBeInstanceOf(ApiError);
      await expect(promise).rejects.toHaveProperty('fieldErrors', {
        email: ['Email is taken'],
      });
      expect(findByEmail).toHaveBeenCalledWith(payload.email);
      expect(createUser).not.toHaveBeenCalled();
    });

    it('throws a login error when the login is already taken', async () => {
      const { service, createUser, findByLogin } = setup();
      findByLogin.mockResolvedValue(existingUser);

      const promise = service.create(payload);

      await expect(promise).rejects.toBeInstanceOf(ApiError);
      await expect(promise).rejects.toHaveProperty('fieldErrors', {
        login: ['Login is taken'],
      });
      expect(findByLogin).toHaveBeenCalledWith(payload.login);
      expect(createUser).not.toHaveBeenCalled();
    });

    it('reports only the email when both the email and the login are taken', async () => {
      const { service, createUser, findByEmail, findByLogin } = setup();
      findByEmail.mockResolvedValue(existingUser);
      findByLogin.mockResolvedValue(existingUser);

      const promise = service.create(payload);

      await expect(promise).rejects.toHaveProperty('fieldErrors', {
        email: ['Email is taken'],
      });
      expect(createUser).not.toHaveBeenCalled();
    });

    it('saves a hash instead of the plain password', async () => {
      const { service, createUser } = setup();

      await service.create(payload);

      const [{ data }] = createUser.mock.calls[0];

      expect(data.password).not.toBe(payload.password);
      await expect(
        bcrypt.compare(payload.password, data.password),
      ).resolves.toBe(true);
    });

    it('passes the other fields to the database unchanged', async () => {
      const { service, createUser } = setup();

      await service.create(payload);

      expect(createUser).toHaveBeenCalledTimes(1);

      const [{ data }] = createUser.mock.calls[0];

      expect(data).toEqual({ ...payload, password: data.password });
    });
  });
});
