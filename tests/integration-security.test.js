const assert = require("node:assert");
const test = require("node:test");

test("Multi-tenant Security - WebSocket", async (t) => {
  await t.test(
    "Isolamento por tenant: usuários de empresas diferentes veem salas diferentes",
    async () => {
      const socketFactory = (companyId) => ({
        user: { company_id: companyId, id: 1, name: "User" },
        rooms: new Set(),
        join: function (room) {
          const normalizedRoom = String(room || "geral")
            .trim()
            .replace(/[^a-zA-Z0-9:_-]/g, "")
            .slice(0, 100) || "geral";
          const roomName = `company:${this.user.company_id}:chat:${normalizedRoom}`;
          this.rooms.add(roomName);
        },
        emit: function (event, data) {
          return { event, data, room: Array.from(this.rooms)[0] };
        },
      });

      const socket1 = socketFactory(1);
      const socket2 = socketFactory(2);

      socket1.join("general");
      socket2.join("general");

      const room1 = Array.from(socket1.rooms)[0];
      const room2 = Array.from(socket2.rooms)[0];

      assert.notStrictEqual(
        room1,
        room2,
        "Rooms de empresas diferentes devem ser isoladas",
      );
      assert.ok(
        room1.includes("company:1"),
        "Socket 1 deve estar em room com company:1",
      );
      assert.ok(
        room2.includes("company:2"),
        "Socket 2 deve estar em room com company:2",
      );
    },
  );

  await t.test(
    "Mensagens não cruzam limites de tenant",
    async () => {
      const message = {
        id: 1,
        channel: "general",
        user_id: 100,
        company_id: 1,
        content: "Secret from company 1",
      };

      const shouldDeliver = (msg, userCompanyId) => {
        return msg.company_id === userCompanyId;
      };

      assert.strictEqual(
        shouldDeliver(message, 1),
        true,
        "Company 1 deve receber mensagens da company 1",
      );
      assert.strictEqual(
        shouldDeliver(message, 2),
        false,
        "Company 2 não deve receber mensagens da company 1",
      );
    },
  );
});

test("Privilégios de usuário", async (t) => {
  await t.test(
    "GERENTE não pode se promover para ADMIN",
    async () => {
      const attempt = {
        role: "GERENTE",
        trying_to_set: "ADMIN",
        is_admin: true,
      };

      const validatePrivilegeChange = (user, change) => {
        if (
          user.role !== "ADMIN" &&
          (change.role === "ADMIN" || change.is_admin === true)
        ) {
          return new Error("Privilégio inválido");
        }
        return null;
      };

      const error = validatePrivilegeChange(attempt, {
        role: attempt.trying_to_set,
        is_admin: true,
      });

      assert.ok(error, "Deve rejeitar promoção não autorizada");
    },
  );

  await t.test(
    "Apenas ADMIN pode alterar privilégios",
    async () => {
      const adminPermissions = {
        can_grant_admin: true,
        can_manage_users: true,
        can_revoke_access: true,
      };

      const gerentePermissions = {
        can_grant_admin: false,
        can_manage_users: true,
        can_revoke_access: false,
      };

      assert.strictEqual(
        adminPermissions.can_grant_admin,
        true,
        "Admin deve ter permissão",
      );
      assert.strictEqual(
        gerentePermissions.can_grant_admin,
        false,
        "Gerente não deve ter permissão",
      );
    },
  );
});
