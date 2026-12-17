import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { InjectDb, type Database } from '../db/database.module';
import { users, type NewUser, type User } from '../db/schema';

export type PublicUser = Pick<User, 'id' | 'phone' | 'name' | 'role'>;

export function toPublicUser(u: User): PublicUser {
  return { id: u.id, phone: u.phone, name: u.name, role: u.role };
}

@Injectable()
export class UsersService {
  constructor(@InjectDb() private readonly db: Database) {}

  async findById(id: string): Promise<User | undefined> {
    return this.db.query.users.findFirst({ where: eq(users.id, id) });
  }

  async findByPhone(phone: string): Promise<User | undefined> {
    return this.db.query.users.findFirst({ where: eq(users.phone, phone) });
  }

  async create(data: NewUser): Promise<User> {
    const [user] = await this.db.insert(users).values(data).returning();
    return user;
  }
}
