"""``/api/v1/account``: the right to erasure. Deleting the account deletes
everything it owns (doctor profiles, settings, templates, patients, visits,
reports, users and their sign-in identities) through ON DELETE CASCADE."""

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy import delete

if __package__:
    from .api_contracts import APIException
    from .api_session import OwnerSession, owner_session
    from .persistence import Account
else:
    from api_contracts import APIException
    from api_session import OwnerSession, owner_session
    from persistence import Account

router = APIRouter()


@router.delete("/account", status_code=status.HTTP_204_NO_CONTENT)
def delete_account(
    confirm: bool = Query(
        default=False, description="Must be true: the deletion cannot be undone."
    ),
    owner: OwnerSession = Depends(owner_session),
) -> Response:
    """Permanently delete the signed-in owner's account and all its data.

    The next request from the same sign-in starts with a new, empty account.
    """
    if not confirm:
        raise APIException(
            status.HTTP_400_BAD_REQUEST,
            "confirmation_required",
            "Pass confirm=true to delete the account and all its data",
        )
    owner.session.execute(delete(Account).where(Account.id == owner.account_id))
    return Response(status_code=status.HTTP_204_NO_CONTENT)
