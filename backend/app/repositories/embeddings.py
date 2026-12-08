"""Local vectors for ranking eligible passages by shared vocabulary."""

import hashlib
import math
import re
from typing import Protocol

from app.schemas.knowledge import Claim

VECTOR_DIMENSIONS = 256
MAX_RETRIEVED_CLAIMS = 24


class EmbeddingProvider(Protocol):
    """Use the same provider for indexing passages and ranking queries."""

    def embed(self, text: str) -> list[float]: ...


class LocalLexicalEmbedding:
    """Normalize a hashed term-frequency vector, reproducible across processes."""

    def embed(self, text: str) -> list[float]:
        vector = [0.0] * VECTOR_DIMENSIONS
        for token in re.findall(r"[^\W_]+", text.casefold()):
            digest = hashlib.blake2b(token.encode(), digest_size=4).digest()
            vector[int.from_bytes(digest, "big") % VECTOR_DIMENSIONS] += 1
        norm = math.sqrt(sum(count * count for count in vector))
        return [count / norm for count in vector] if norm else vector


def claim_search_text(canonical_inci: str, claim: Claim) -> str:
    return " ".join((
        canonical_inci, claim.claim_category, claim.statement,
        claim.supporting_passage, claim.exposure_route, claim.exposure_context,
    ))
