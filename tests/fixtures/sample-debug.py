# Test fixture: Python debug leftovers
def process():
    print("debug output")
    breakpoint()
    import pdb; pdb.set_trace()
    return True
