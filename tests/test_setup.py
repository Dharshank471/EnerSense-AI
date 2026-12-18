import pytest
from scripts import bootstrap


def test_bootstrap_preserves_existing_input(tmp_path):
    path = tmp_path / bootstrap.RAW
    path.parent.mkdir(parents=True)
    path.write_bytes(b"custom input")
    with pytest.raises(ValueError, match="checksum"):
        bootstrap.ensure(tmp_path)
    assert path.read_bytes() == b"custom input"


def test_cached_archive_and_repeat_setup(tmp_path):
    import zipfile

    path = tmp_path / bootstrap.RAW
    path.parent.mkdir(parents=True)
    with zipfile.ZipFile(path.with_name("uci374.zip"), "w") as archive:
        archive.write(bootstrap.ROOT / bootstrap.RAW, path.name)
    bootstrap.ensure(tmp_path)
    timestamp = path.stat().st_mtime_ns
    bootstrap.ensure(tmp_path)
    assert path.stat().st_mtime_ns == timestamp
