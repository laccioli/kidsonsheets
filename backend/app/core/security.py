"""Hash de senha (Argon2id), tokens de sessão e limite de tentativas de login."""

import hashlib
import secrets
import time
from collections import deque
from collections.abc import Callable

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError

SESSION_COOKIE = "kob_session"

_hasher = PasswordHasher()  # argon2-cffi usa Argon2id por padrão
# Hash de uma senha descartável: verificar contra ele quando o usuário não existe
# deixa o tempo de resposta parecido com o de senha errada.
_DUMMY_HASH = _hasher.hash(secrets.token_urlsafe(16))


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password_hash: str | None, password: str) -> bool:
    """Confere a senha; com `password_hash=None` gasta o mesmo tempo e devolve False."""
    try:
        return _hasher.verify(password_hash or _DUMMY_HASH, password) and password_hash is not None
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


def needs_rehash(password_hash: str) -> bool:
    return _hasher.check_needs_rehash(password_hash)


def new_session_token() -> str:
    """Token opaco que só vai para o cookie; no banco fica o sha256."""
    return secrets.token_urlsafe(32)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


class LoginRateLimiter:
    """Conta falhas de login por chave (username_key) dentro de uma janela deslizante, em memória."""

    def __init__(
        self,
        max_attempts: int,
        window_seconds: int,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self.max_attempts = max_attempts
        self.window_seconds = window_seconds
        self._clock = clock
        self._failures: dict[str, deque[float]] = {}

    def _prune(self, key: str) -> deque[float] | None:
        failures = self._failures.get(key)
        if failures is None:
            return None
        limit = self._clock() - self.window_seconds
        while failures and failures[0] <= limit:
            failures.popleft()
        if not failures:
            del self._failures[key]
            return None
        return failures

    def is_blocked(self, key: str) -> bool:
        failures = self._prune(key)
        return failures is not None and len(failures) >= self.max_attempts

    def record_failure(self, key: str) -> None:
        self._prune(key)
        self._failures.setdefault(key, deque()).append(self._clock())

    def reset(self, key: str) -> None:
        self._failures.pop(key, None)
