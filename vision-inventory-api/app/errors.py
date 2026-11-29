class VisionError(Exception):
    """An error with an HTTP status code and a message that is safe to show the client."""

    def __init__(self, status_code: int, message: str):
        super().__init__(message)
        self.status_code = status_code
        self.message = message
